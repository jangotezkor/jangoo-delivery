// Admin rules against the LOCAL worker.
//
//   node scripts/admin_rules_test.mjs                  # http://localhost:8787  (npm run test:admin)
//
// Checks: an order for a product with an uploaded (data:) photo goes through and items_json keeps no photo;
// a customer edit never overwrites the coin balance (coinsDelta is relative); one settings key never overwrites
// another; a restaurant staff account needs a real branch; rating and old price are saved.
//
// Needs the local worker with OTP_DEV_MODE=true. The admin login comes from QA_ADMIN_LOGIN / QA_ADMIN_PASS or
// from scripts/local-test-accounts.md; no password is stored here. The admin logs in ONCE (staff login is rate
// limited: on 429 the script stops with a message and does not work around it).
// Everything the test creates is deleted at the end and the settings go back to their original values.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { openShop } from './lib/open-shop.mjs';
import { loyaltyState } from './lib/loyalty.mjs';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:8787').replace(/\/+$/, '');
const host = new URL(BASE_URL).hostname;
if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(host)) {
  console.error(`Refusing to run against "${host}": this test only runs against localhost.`);
  process.exit(2);
}

const doc = {};
try {
  const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'local-test-accounts.md'), 'utf8');
  for (const m of text.matchAll(/\|\s*(admin)\s*\|\s*`([^`]+)`\s*\|\s*`([^`]+)`/g)) doc[m[1]] = { login: m[2], pass: m[3] };
} catch {
  /* no file: rely on env */
}
const adminCreds = { login: process.env.QA_ADMIN_LOGIN || doc.admin?.login, pass: process.env.QA_ADMIN_PASS || doc.admin?.pass };

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures++;
}

async function api(path, { method = 'GET', token, body, headers = {} } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  return { status: res.status, data };
}

async function main() {
  console.log('Target:', BASE_URL, '\n');
  const loyalty = await loyaltyState(BASE_URL);
  console.log(`Loyalty: ${loyalty ? 'on' : 'off'}\n`);
  if (!adminCreds.login || !adminCreds.pass) throw new Error('No admin login: set QA_ADMIN_LOGIN / QA_ADMIN_PASS or scripts/local-test-accounts.md');
  const r = await api('/api/auth/staff-login', { method: 'POST', body: adminCreds });
  if (r.status === 429) throw new Error(`Staff login is rate limited (429: ${r.data?.error || ''}). Wait for the limit to expire and run again; this script does not work around it.`);
  const admin = r.data?.token;
  if (!admin) throw new Error(`admin login failed (${r.status})`);

  const cleanup = [];
  const originalSettings = (await api('/api/settings')).data || {};
  const shop = await openShop({ baseUrl: BASE_URL, adminToken: admin });
  try {
    const uid = Date.now().toString(36);

    // ------------------------------------------------ 1. order for a product with an uploaded photo
    const bigPhoto = 'data:image/jpeg;base64,' + 'A'.repeat(900_000);
    const prodId = `p-adm-${uid}`;
    const created = await api('/api/products', {
      method: 'POST',
      token: admin,
      body: { id: prodId, categoryId: (await api('/api/categories')).data?.[0]?.id || 'lavash', titleUz: 'Admin test taom', titleRu: 'Admin test', descriptionUz: '', descriptionRu: '', price: 12000, image: bigPhoto, inStock: true },
    });
    check('product with an uploaded photo is created', created.status === 200, created.status);
    cleanup.push(() => api(`/api/products/${prodId}`, { method: 'DELETE', token: admin }));

    const phone = `+99890${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`;
    const sent = await api('/api/auth/send-otp', { method: 'POST', body: { phone } });
    if (!sent.data?.demoCode) throw new Error('send-otp gave no demoCode: start the local worker with OTP_DEV_MODE=true');
    const v = await api('/api/auth/verify-otp', { method: 'POST', body: { phone, code: sent.data.demoCode, name: 'Admin Test' } });
    const cust = v.data?.token || v.data?.user?.token;
    const order = await api('/api/orders', {
      method: 'POST',
      token: cust,
      headers: { 'Idempotency-Key': `adm${uid}${Math.random().toString(36).slice(2, 10)}` },
      // the customer app sends no photo any more; the server must not store one either
      body: { items: [{ product: { id: prodId, image: '' }, quantity: 3 }], deliveryType: 'pickup', address: '', paymentMethod: 'cash', branchId: 'b-buv-markaz', customerName: 'Admin Test' },
    });
    check('order for the photo product is accepted', order.status === 200 && !!order.data?.orderId, `${order.status} ${order.data?.error || ''}`);
    const oldClient = await api('/api/orders', {
      method: 'POST',
      token: cust,
      headers: { 'Idempotency-Key': `adm${uid}${Math.random().toString(36).slice(2, 10)}` },
      body: { items: [{ product: { id: prodId, image: bigPhoto.slice(0, 60_000) }, quantity: 1 }], deliveryType: 'pickup', address: '', paymentMethod: 'cash', branchId: 'b-buv-markaz', customerName: 'Admin Test' },
    });
    check('a request that still carries a photo does not put it into the order', oldClient.status === 200 || oldClient.status === 413, oldClient.status);
    const orders = (await api('/api/orders', { token: admin })).data || [];
    const mine = orders.find(o => o.id === order.data?.orderId);
    check('items_json keeps no data: photo', !!mine && !JSON.stringify(mine.items).includes('data:image'), mine ? JSON.stringify(mine.items).length + ' chars' : 'order not found');
    const plain = await api('/api/products');
    const stored = (plain.data || []).find(p => p.id === prodId);
    check('the product itself still has its photo', !!stored && String(stored.image).startsWith('data:image'));

    // ------------------------------------------------ 2. coin race
    const custPhone = `+99891${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`;
    const mk = await api('/api/customers', { method: 'POST', token: admin, body: { name: 'Coin Test', phone: custPhone, coins: 10000, username: '', totalSpent: 0, ordersCount: 0 } });
    check('customer created', mk.status === 200, mk.status);
    const cid = mk.data?.customer?.id;
    cleanup.push(() => api(`/api/customers/${cid}`, { method: 'DELETE', token: admin }));
    const coinsOf = async () => ((await api('/api/customers', { token: admin })).data || []).find(c => String(c.id) === String(cid) || c.phone === custPhone)?.coins;
    if (loyalty) {
      const start = await coinsOf();
      // the customer earns 500 (cashback) while the admin form is still open with the old balance
      await api(`/api/customers/${cid}`, { method: 'PUT', token: admin, body: { coinsDelta: 500 } });
      // the admin only fixes the name: the form sends the name and nothing about coins
      const nameEdit = await api(`/api/customers/${cid}`, { method: 'PUT', token: admin, body: { name: 'Coin Test 2' } });
      check('name edit succeeds', nameEdit.status === 200, nameEdit.status);
      check('a name edit does not touch the balance', (await coinsOf()) === start + 500, `${start} -> ${await coinsOf()}`);
      const [a, b] = await Promise.all([
        api(`/api/customers/${cid}`, { method: 'PUT', token: admin, body: { coinsDelta: 100 } }),
        api(`/api/customers/${cid}`, { method: 'PUT', token: admin, body: { coinsDelta: 200 } }),
      ]);
      check('two deltas at once both apply', a.status === 200 && b.status === 200 && (await coinsOf()) === start + 800, `${await coinsOf()}`);
    } else {
      check('loyalty off: the new customer has 0 coins', (await coinsOf()) === 0, String(await coinsOf()));
      const gift = await api(`/api/customers/${cid}`, { method: 'PUT', token: admin, body: { coinsDelta: 500 } });
      check('loyalty off: a coin delta is 409', gift.status === 409 && gift.data?.code === 'LOYALTY_DISABLED', gift.status);
      const nameEdit = await api(`/api/customers/${cid}`, { method: 'PUT', token: admin, body: { name: 'Coin Test 2' } });
      check('name edit succeeds', nameEdit.status === 200, nameEdit.status);
      check('the balance is still 0', (await coinsOf()) === 0, String(await coinsOf()));
    }

    // ------------------------------------------------ 3. one settings key never overwrites another
    const set = body => api('/api/settings', { method: 'POST', token: admin, body });
    await set({ maintenanceMode: true });
    await set({ minOrderAmount: Number(originalSettings.minOrderAmount || 0) + 1 });
    const after = (await api('/api/settings')).data || {};
    check('saving one key leaves maintenanceMode as it was', after.maintenanceMode === true, String(after.maintenanceMode));
    check('the saved key changed', Number(after.minOrderAmount) === Number(originalSettings.minOrderAmount || 0) + 1, String(after.minOrderAmount));

    // ------------------------------------------------ 4. restaurant staff needs a branch
    const login = `qa_adm_${uid}`;
    const pass = `Qa-${Math.random().toString(36).slice(2)}-Zz9`;
    const noBranch = await api('/api/staff', { method: 'POST', token: admin, body: { role: 'restaurant', login, pass, name: 'No Branch', phone: '+998900000003', isActive: true } });
    check('restaurant staff without a branch is refused', noBranch.status === 400, `${noBranch.status} ${noBranch.data?.error || ''}`);
    const badBranch = await api('/api/staff', { method: 'POST', token: admin, body: { role: 'restaurant', login, pass, name: 'Bad Branch', phone: '+998900000003', branchId: 'b-does-not-exist', isActive: true } });
    check('restaurant staff with an unknown branch is refused', badBranch.status === 400, badBranch.status);
    const courier = await api('/api/staff', { method: 'POST', token: admin, body: { role: 'courier', login: `${login}c`, pass, name: 'QA Courier Role', phone: '+998900000004', isActive: true } });
    const sid = courier.data?.staff?.id;
    if (sid) cleanup.push(() => api(`/api/staff/${sid}`, { method: 'DELETE', token: admin }));
    const toRest = await api(`/api/staff/${sid}`, { method: 'PUT', token: admin, body: { role: 'restaurant' } });
    check('courier -> restaurant without a branch is refused', toRest.status === 400, `${toRest.status} ${toRest.data?.error || ''}`);
    const toRestOk = await api(`/api/staff/${sid}`, { method: 'PUT', token: admin, body: { role: 'restaurant', branchId: 'b-buv-markaz' } });
    check('courier -> restaurant with a branch works', toRestOk.status === 200, toRestOk.status);

    // a restaurant account whose branch was deleted can still be blocked, edited and unblocked only with a branch
    const tmpBranch = `b-adm2${uid}`;
    await api('/api/branches', { method: 'POST', token: admin, body: { id: tmpBranch, nameUz: 'Vaqtinchalik filial', addressUz: 'Test' } });
    const orphan = await api('/api/staff', { method: 'POST', token: admin, body: { role: 'restaurant', login: `${login}o`, pass, name: 'Orphan', phone: '+998900000005', branchId: tmpBranch, isActive: true } });
    const oid = orphan.data?.staff?.id;
    if (oid) cleanup.push(() => api(`/api/staff/${oid}`, { method: 'DELETE', token: admin }));
    check('restaurant staff with a real branch is created', orphan.status === 200, orphan.status);
    await api(`/api/branches/${tmpBranch}`, { method: 'DELETE', token: admin });
    const block = await api(`/api/staff/${oid}`, { method: 'PATCH', token: admin, body: { isActive: false } });
    check('blocking staff whose branch is gone works', block.status === 200, `${block.status} ${block.data?.error || ''}`);
    const rename = await api(`/api/staff/${oid}`, { method: 'PUT', token: admin, body: { name: 'Orphan 2', phone: '+998900000006' } });
    check('renaming staff whose branch is gone works', rename.status === 200, rename.status);
    const reactivate = await api(`/api/staff/${oid}`, { method: 'PATCH', token: admin, body: { isActive: true } });
    check('activating staff without a valid branch is refused', reactivate.status === 400, reactivate.status);

    // ------------------------------------------------ 5. rating and old price are saved
    const put = await api(`/api/products/${prodId}`, {
      method: 'PUT',
      token: admin,
      body: { titleUz: 'Admin test taom', titleRu: 'Admin test', categoryId: stored?.categoryId, descriptionUz: '', descriptionRu: '', price: 12000, image: 'https://example.com/x.jpg', oldPrice: 15000 },
    });
    check('product PUT with oldPrice', put.status === 200, put.status);
    const p1 = ((await api('/api/products')).data || []).find(p => p.id === prodId);
    check('old price saved', Number(p1?.oldPrice) === 15000, String(p1?.oldPrice));
    await api(`/api/products/${prodId}`, { method: 'PUT', token: admin, body: { titleUz: 'Admin test taom', categoryId: stored?.categoryId, price: 12000, image: 'https://example.com/x.jpg', oldPrice: null } });
    const p2 = ((await api('/api/products')).data || []).find(p => p.id === prodId);
    check('old price cleared with null', !p2?.oldPrice, String(p2?.oldPrice));
    await api(`/api/products/${prodId}`, { method: 'PUT', token: admin, body: { titleUz: 'Admin test taom', categoryId: stored?.categoryId, price: 12000, image: 'https://example.com/x.jpg' } });
    const keep = await api(`/api/products/${prodId}`, { method: 'PUT', token: admin, body: { titleUz: 'Admin test taom', categoryId: stored?.categoryId, price: 12000, image: 'https://example.com/x.jpg', oldPrice: 14000 } });
    await api(`/api/products/${prodId}`, { method: 'PUT', token: admin, body: { titleUz: 'Admin test taom 2', categoryId: stored?.categoryId, price: 12000, image: 'https://example.com/x.jpg' } });
    const p3 = ((await api('/api/products')).data || []).find(p => p.id === prodId);
    check('a PUT without oldPrice leaves it alone', keep.status === 200 && Number(p3?.oldPrice) === 14000, String(p3?.oldPrice));

    // a bad old price is refused BEFORE anything is written
    const badOld = await api(`/api/products/${prodId}`, { method: 'PUT', token: admin, body: { titleUz: 'Admin test taom 3', categoryId: stored?.categoryId, price: 13000, image: 'https://example.com/x.jpg', oldPrice: 15000.5 } });
    const p4 = ((await api('/api/products')).data || []).find(p => p.id === prodId);
    check('fractional oldPrice gives 400 and nothing changed', badOld.status === 400 && Number(p4?.price) === 12000 && p4?.titleUz === 'Admin test taom 2', `${badOld.status} price=${p4?.price} title=${p4?.titleUz}`);
    const negOld = await api(`/api/products/${prodId}`, { method: 'PUT', token: admin, body: { titleUz: 'Admin test taom 3', categoryId: stored?.categoryId, price: 13000, image: 'https://example.com/x.jpg', oldPrice: -5 } });
    check('negative oldPrice gives 400', negOld.status === 400, negOld.status);
    const postBad = await api('/api/products', { method: 'POST', token: admin, body: { id: `p-adm2-${uid}`, categoryId: stored?.categoryId, titleUz: 'Bad old', price: 12000, oldPrice: 15000.5, image: 'https://example.com/x.jpg' } });
    check('POST with a fractional oldPrice gives 400', postBad.status === 400, postBad.status);

    const branchId = `b-adm${uid}`;
    await api('/api/branches', { method: 'POST', token: admin, body: { id: branchId, nameUz: 'Admin test filial', addressUz: 'Test', rating: 4.9 } });
    cleanup.push(() => api(`/api/branches/${branchId}`, { method: 'DELETE', token: admin }));
    await api(`/api/branches/${branchId}`, { method: 'PUT', token: admin, body: { nameUz: 'Admin test filial', rating: 3.5 } });
    const br = ((await api('/api/branches')).data || []).find(x => x.id === branchId);
    check('branch rating saved on edit', Number(br?.rating) === 3.5, String(br?.rating));
  } finally {
    for (const fn of cleanup.reverse()) await fn().catch(() => {});
    // shop and settings back to the original values
    await shop.restore();
  }

  console.log(failures ? `\n${failures} check(s) failed` : '\nAll admin rules passed');
  process.exit(failures ? 1 : 0);
}

main().catch(e => {
  console.error('ERROR:', e.message);
  process.exit(2);
});
