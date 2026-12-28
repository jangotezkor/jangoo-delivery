// Order rules: closed branch, maintenance, no order minimum, blocked customer, no deletes (LOCAL ONLY).
//
//   node scripts/order_rules_test.mjs          # local worker on http://localhost:8787
//   BASE_URL=http://127.0.0.1:8787 node scripts/order_rules_test.mjs
//
// Needs the local worker started with OTP_DEV_MODE=true (send-otp then returns `demoCode`).
// One admin login per run (the staff login limit is never bypassed: on 429 the script stops).
// It uses its own temporary branch, product and promo codes and removes them; the shop settings and
// b-buv-markaz are restored by scripts/lib/open-shop.mjs. Test orders are cancelled, not deleted
// (orders cannot be deleted any more) and stay in the LOCAL database.

import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { openShop } from './lib/open-shop.mjs';
import { loyaltyState } from './lib/loyalty.mjs';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:8787').replace(/\/+$/, '');
const host = new URL(BASE_URL).hostname;
if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(host)) {
  console.error(`Refusing to run against "${host}": this test only runs against localhost.`);
  process.exit(2);
}

const here = dirname(fileURLToPath(import.meta.url));
function adminFromDoc() {
  try {
    const doc = readFileSync(join(here, 'local-test-accounts.md'), 'utf8');
    const m = doc.match(/\|\s*admin\s*\|\s*`([^`]+)`\s*\|\s*`([^`]+)`/);
    return m ? { login: m[1], pass: m[2] } : {};
  } catch {
    return {};
  }
}
const doc = adminFromDoc();
const adminCreds = { login: process.env.QA_ADMIN_LOGIN || doc.login, pass: process.env.QA_ADMIN_PASS || doc.pass };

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
  try { data = await res.json(); } catch { /* empty body */ }
  return { status: res.status, data, allow: res.headers.get('Allow') };
}

const rand = () => Math.random().toString(36).slice(2, 10);
const randPhone = () => `+99890${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`;

async function login(phone) {
  const sent = await api('/api/auth/send-otp', { method: 'POST', body: { phone } });
  if (!sent.data?.demoCode) throw new Error('send-otp gave no demoCode: start the local worker with OTP_DEV_MODE=true');
  const v = await api('/api/auth/verify-otp', { method: 'POST', body: { phone, code: sent.data.demoCode, name: 'Rules Test' } });
  const token = v.data?.token || v.data?.user?.token;
  if (!token) throw new Error(`verify-otp failed (${v.status})`);
  return { phone, token, id: v.data?.user?.id };
}
const newCustomer = () => login(randPhone());

let admin = '';
let branchId = '';
let productId = '';
const PRICE = 10_000;
const createdOrders = [];
const rejections = []; // every new-rule rejection, for the errorRu check

function place(cust, opts = {}) {
  const key = opts.key || `rk-${Date.now().toString(36)}-${rand()}`;
  const body = {
    items: [{ cartItemId: `c-${rand()}`, quantity: opts.qty ?? 2, product: { id: opts.productId || productId } }],
    branchId: opts.branchId ?? branchId,
    deliveryType: opts.deliveryType || 'delivery',
    address: opts.address ?? 'Test manzil 1',
    lat: opts.lat,
    lng: opts.lng,
    customerName: 'Rules Test',
    paymentMethod: 'cash',
    promoCode: opts.promoCode,
    coinsUsed: opts.coinsUsed || 0,
    clientRequestId: key,
  };
  return api('/api/orders', { method: 'POST', token: cust.token, body, headers: { 'Idempotency-Key': key } }).then(r => {
    r.key = key;
    if (r.status === 200 && r.data?.orderId && !r.data.replayed) createdOrders.push(r.data.orderId);
    if ([403, 409, 503].includes(r.status) && r.data?.code) rejections.push(r);
    return r;
  });
}

const setBranch = patch => api(`/api/branches/${branchId}`, { method: 'PUT', token: admin, body: patch });
const setSettings = body => api('/api/settings', { method: 'POST', token: admin, body });
const coinsOf = async c => ((await api('/api/auth/me', { token: c.token })).data?.user?.coins);
const promoUsed = async id => ((await api('/api/promos', { token: admin })).data || []).find(p => p.id === id)?.usedCount;
const auditCount = async (action, needle) =>
  ((await api('/api/audit-logs', { token: admin })).data || []).filter(l => l.action === action && String(l.details).includes(needle)).length;

const hhmm = min => {
  const v = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
};
const tashkentMinutes = () => Math.floor((Date.now() + 5 * 3_600_000) / 60_000) % 1440;

let shop = null;

async function main() {
  console.log('Target:', BASE_URL, '\n');
  const loyalty = await loyaltyState(BASE_URL);
  console.log(`Loyalty: ${loyalty ? 'on' : 'off'}\n`);
  if (!adminCreds.login || !adminCreds.pass) throw new Error('No admin login: set QA_ADMIN_LOGIN / QA_ADMIN_PASS or scripts/local-test-accounts.md');
  const r = await api('/api/auth/staff-login', { method: 'POST', body: adminCreds });
  if (r.status === 429) throw new Error(`Staff login is rate limited (429: ${r.data?.error || ''}). Wait for the limit to expire and run again; this script does not work around it.`);
  admin = r.data?.token;
  if (!admin) throw new Error(`admin login failed (${r.status})`);
  shop = await openShop({ baseUrl: BASE_URL, adminToken: admin });

  const uid = Date.now().toString(36);
  branchId = `b-rul${uid}`;
  productId = `p-rul${uid}`;
  const promoIds = [];
  try {
    await api('/api/branches', { method: 'POST', token: admin, body: { id: branchId, nameUz: 'Qoidalar filiali', nameRu: 'Филиал правил', addressUz: 'Test', workHours: '24/7', isOpen: true, status: 'active' } });
    const cats = (await api('/api/categories')).data || [];
    const pr = await api('/api/products', { method: 'POST', token: admin, body: { id: productId, categoryId: cats[0]?.id || 'lavash', titleUz: 'Qoida taomi', titleRu: 'Блюдо', descriptionUz: '', descriptionRu: '', price: PRICE, image: '', inStock: true } });
    if (pr.status !== 200) throw new Error(`test product not created (${pr.status})`);

    // ------------------------------------------------ 1. open / manually closed / blocked / pending branch
    const c1 = await newCustomer();
    const ok1 = await place(c1);
    check('1  open branch: order accepted', ok1.status === 200, `${ok1.status} ${ok1.data?.error || ''}`);
    await setBranch({ isOpen: false });
    const closed = await place(c1);
    check('1  isOpen=false: 409 BRANCH_CLOSED', closed.status === 409 && closed.data?.code === 'BRANCH_CLOSED' && closed.data?.branchId === branchId, `${closed.status} ${closed.data?.code}`);
    await setBranch({ isOpen: true, status: 'blocked' });
    const blockedB = await place(c1);
    check('1  status blocked: 409 BRANCH_CLOSED', blockedB.status === 409 && blockedB.data?.code === 'BRANCH_CLOSED', `${blockedB.status} ${blockedB.data?.code}`);
    await setBranch({ status: 'pending' });
    const pend = await place(c1);
    check('1  status pending: 409 BRANCH_CLOSED', pend.status === 409 && pend.data?.code === 'BRANCH_CLOSED', `${pend.status} ${pend.data?.code}`);
    await setBranch({ status: 'active', isOpen: true });

    // ------------------------------------------------ 2. working hours (Tashkent time)
    const now = tashkentMinutes();
    await setBranch({ workHours: `${hhmm(now - 60)} - ${hhmm(now + 60)}` });
    const inside = await place(c1);
    check('2  inside the hours: accepted', inside.status === 200, `${inside.status} ${inside.data?.error || ''}`);
    await setBranch({ workHours: `${hhmm(now + 60)} - ${hhmm(now + 120)}` });
    const outside = await place(c1);
    check('2  outside the hours: 409 with opensAt', outside.status === 409 && outside.data?.code === 'BRANCH_CLOSED' && outside.data?.opensAt === hhmm(now + 60), `${outside.status} ${outside.data?.opensAt} want ${hhmm(now + 60)}`);
    await setBranch({ workHours: '24/7' });
    const all = await place(c1);
    check('2  24/7: accepted', all.status === 200, all.status);
    await setBranch({ workHours: 'har kuni ertalabdan' });
    const junk = await place(c1);
    check('2  unreadable hours text does not reject', junk.status === 200, junk.status);
    await setBranch({ workHours: '24/7' });

    // ------------------------------------------------ 3. getBranchState at fixed times
    try {
      const { getBranchState } = await import(pathToFileURL(join(here, '..', 'src', 'utils', 'branchHours.ts')).href);
      const at = (h, m) => Date.UTC(2026, 0, 10, h - 5, m); // Tashkent is UTC+5
      const b = { isOpen: true, workHours: '09:00 - 02:00' };
      check('3  01:59 is open', getBranchState(b, at(1, 59)).open === true);
      check('3  02:00 is closed', getBranchState(b, at(2, 0)).open === false);
      check('3  08:59 is closed', getBranchState(b, at(8, 59)).open === false);
      check('3  09:00 is open', getBranchState(b, at(9, 0)).open === true);
      check('3  status "blocked" is closed', getBranchState({ ...b, status: 'blocked' }, at(12, 0)).open === false);
    } catch (e) {
      // Node could not load the .ts file: the same rule through the API with a range that crosses midnight
      console.log('     (branchHours.ts not importable here, checking through the API)', String(e.message).slice(0, 80));
      const n = tashkentMinutes();
      await setBranch({ workHours: `${hhmm(n + 30)} - ${hhmm(n - 30)}` });
      const cross = await place(c1);
      check('3  range across midnight, inside: accepted', cross.status === 200, cross.status);
      await setBranch({ workHours: '24/7' });
    }

    // ------------------------------------------------ 4. maintenance (the settings cache must not hide it)
    await api('/api/settings'); // warm the public cache
    const c4 = await newCustomer();
    await setSettings({ maintenanceMode: true });
    const m1 = await place(c4);
    check('4  maintenance on: 503 MAINTENANCE right away', m1.status === 503 && m1.data?.code === 'MAINTENANCE', `${m1.status} ${m1.data?.code}`);
    await setSettings({ maintenanceMode: false });
    const m2 = await place(c4);
    check('4  maintenance off: accepted right away', m2.status === 200, `${m2.status} ${m2.data?.error || ''}`);

    // ------------------------------------------------ 5. no order minimum (only a promo code has its own)
    const c5 = await newCustomer();
    await setSettings({ minOrderAmount: 1_000_000 });
    const cfg = (await api('/api/settings')).data || {};
    check('5  the stored minOrderAmount is kept', Number(cfg.minOrderAmount) === 1_000_000, String(cfg.minOrderAmount));
    const fee = Number(cfg.freeDeliveryThreshold) > PRICE ? Number(cfg.defaultDeliveryFee) : 0;
    const one = await place(c5, { qty: 1 });
    check('5  one dish, delivery: accepted with the usual fee', one.status === 200 && one.data?.order?.subtotal === PRICE && one.data?.order?.deliveryFee === fee, `${one.status} subtotal ${one.data?.order?.subtotal} fee ${one.data?.order?.deliveryFee} want ${fee}`);
    const onePickup = await place(c5, { qty: 1, deliveryType: 'pickup' });
    check('5  one dish, pickup: accepted with no fee', onePickup.status === 200 && onePickup.data?.order?.deliveryFee === 0, `${onePickup.status} fee ${onePickup.data?.order?.deliveryFee}`);
    const cheapId = `p-cheap${uid}`;
    try {
      await api('/api/products', { method: 'POST', token: admin, body: { id: cheapId, categoryId: cats[0]?.id || 'lavash', titleUz: 'Arzon taom', titleRu: 'Дешёвое блюдо', descriptionUz: '', descriptionRu: '', price: 1_000, image: '', inStock: true } });
      const cheap = await place(c5, { qty: 1, deliveryType: 'pickup', productId: cheapId });
      check('5  a 1 000 so\'m order: accepted', cheap.status === 200 && cheap.data?.order?.subtotal === 1_000, `${cheap.status} ${cheap.data?.error || ''}`);
    } finally {
      await api(`/api/products/${cheapId}`, { method: 'DELETE', token: admin }).catch(() => {});
    }
    const pid = `pr-rul${uid}`;
    promoIds.push(pid);
    await api('/api/promos', { method: 'POST', token: admin, body: { id: pid, code: `RUL${uid.toUpperCase()}`, discountType: 'fixed', discountValue: 5000, minOrderAmount: 2 * PRICE, maxUses: 500, isActive: true, oncePerUser: false, descriptionUz: 'test' } });
    const under = await place(c5, { qty: 1, promoCode: `RUL${uid.toUpperCase()}` });
    check('5  below the promo minimum: accepted without the discount', under.status === 200 && under.data?.order?.discount === 0, `${under.status} discount ${under.data?.order?.discount}`);
    const reached = await place(c5, { qty: 2, promoCode: `RUL${uid.toUpperCase()}` });
    check('5  at the promo minimum: the discount applies', reached.status === 200 && reached.data?.order?.discount === 5000, `${reached.status} discount ${reached.data?.order?.discount}`);
    await setSettings({ minOrderAmount: 0 });

    // ------------------------------------------------ 6. replay beats every new rule
    const c6 = await newCustomer();
    const first = await place(c6, { key: `rk-replay-${uid}` });
    await setBranch({ isOpen: false });
    const rp1 = await place(c6, { key: `rk-replay-${uid}` });
    check('6  branch closed: same key gives the same order', rp1.status === 200 && rp1.data?.replayed === true && rp1.data?.orderId === first.data?.orderId, `${rp1.status}`);
    await setBranch({ isOpen: true });
    await setSettings({ maintenanceMode: true });
    const rp2 = await place(c6, { key: `rk-replay-${uid}` });
    check('6  maintenance on: same key gives the same order', rp2.status === 200 && rp2.data?.replayed === true && rp2.data?.orderId === first.data?.orderId, `${rp2.status}`);
    await setSettings({ maintenanceMode: false });
    const patchBlock = await api(`/api/customers/${c6.id}`, { method: 'PATCH', token: admin, body: { isBlocked: true } });
    const rp3 = await place(c6, { key: `rk-replay-${uid}` });
    check('6  customer blocked: same key gives the same order', patchBlock.status === 200 && rp3.status === 200 && rp3.data?.replayed === true && rp3.data?.orderId === first.data?.orderId, `${patchBlock.status}/${rp3.status}`);
    await api(`/api/customers/${c6.id}`, { method: 'PATCH', token: admin, body: { isBlocked: false } });

    // ------------------------------------------------ 7. a rejected order changes nothing
    const c7 = await newCustomer();
    const oneTime = `pr-one${uid}`;
    promoIds.push(oneTime);
    const oneCode = `ONE${uid.toUpperCase()}`;
    await api('/api/promos', { method: 'POST', token: admin, body: { id: oneTime, code: oneCode, discountType: 'fixed', discountValue: 3000, minOrderAmount: 0, maxUses: 500, isActive: true, oncePerUser: true, descriptionUz: 'test' } });
    const coins0 = await coinsOf(c7);
    const used0 = await promoUsed(oneTime);
    await setBranch({ isOpen: false });
    const key7 = `rk-rej-${uid}`;
    const rej = await place(c7, { key: key7, promoCode: oneCode, coinsUsed: 3000 });
    check('7  rejected with a promo and coins: 409', rej.status === 409, rej.status);
    check('7  J-Coins unchanged', (await coinsOf(c7)) === coins0, `${coins0} -> ${await coinsOf(c7)}`);
    check('7  promo usedCount unchanged', (await promoUsed(oneTime)) === used0, `${used0} -> ${await promoUsed(oneTime)}`);
    await setBranch({ isOpen: true });
    if (loyalty) {
      const again = await place(c7, { key: key7, promoCode: oneCode, coinsUsed: 3000 });
      check('7  after reopening the same key and the one-time promo work', again.status === 200 && again.data?.order?.discount === 6000, `${again.status} discount ${again.data?.order?.discount}`);
    } else {
      const off = await place(c7, { key: key7, promoCode: oneCode, coinsUsed: 3000 });
      check('7  coins while loyalty is off: 409 LOYALTY_DISABLED, promo untouched', off.status === 409 && off.data?.code === 'LOYALTY_DISABLED' && (await promoUsed(oneTime)) === used0, `${off.status} ${off.data?.code}`);
      const again = await place(c7, { key: key7, promoCode: oneCode });
      check('7  the same key without coins and the one-time promo work', again.status === 200 && again.data?.order?.discount === 3000, `${again.status} discount ${again.data?.order?.discount}`);
    }

    // ------------------------------------------------ 8. rejected attempts do not use the order limit
    const c8 = await newCustomer();
    await setBranch({ isOpen: false });
    const codes = [];
    for (let i = 0; i < 11; i++) codes.push((await place(c8)).data?.code || 'other');
    check('8  11 attempts to a closed branch are all BRANCH_CLOSED (no 429)', codes.every(c => c === 'BRANCH_CLOSED'), [...new Set(codes)].join(','));
    await setBranch({ isOpen: true });
    const after8 = await place(c8);
    check('8  the customer can still order afterwards', after8.status === 200, `${after8.status} ${after8.data?.error || ''}`);

    // ------------------------------------------------ 9. blocked customer
    const c9 = await newCustomer();
    const live = await place(c9);
    const liveId = live.data?.orderId;
    const blockRes = await api(`/api/customers/${c9.id}`, { method: 'PATCH', token: admin, body: { isBlocked: true } });
    check('9  admin blocks the customer', blockRes.status === 200, blockRes.status);
    const deny = await place(c9);
    check('9  blocked: order 403 CUSTOMER_BLOCKED with the support phone', deny.status === 403 && deny.data?.code === 'CUSTOMER_BLOCKED' && Boolean(deny.data?.supportPhone), `${deny.status} ${deny.data?.code}`);
    const me = await api('/api/auth/me', { token: c9.token });
    check('9  /api/auth/me still works and says isBlocked', me.status === 200 && me.data?.user?.isBlocked === true, `${me.status} ${me.data?.user?.isBlocked}`);
    const relog = await login(c9.phone).catch(() => null);
    check('9  signing in again works', Boolean(relog?.token));
    const mine = await api('/api/orders', { token: relog?.token || c9.token });
    check('9  old orders are still visible', mine.status === 200 && JSON.stringify(mine.data).includes(liveId), mine.status);
    const adv = await api(`/api/orders/${liveId}`, { method: 'PATCH', token: admin, body: { status: 'cooking' } });
    check('9  an active order can still move forward', adv.status === 200, `${adv.status} ${adv.data?.error || ''}`);
    const listed = ((await api('/api/customers', { token: admin })).data || []).find(c => c.id === c9.id);
    check('9  the customer list shows isBlocked', listed?.isBlocked === true);

    // ------------------------------------------------ 10. ways around a block
    const del = await api(`/api/customers/${c9.id}`, { method: 'DELETE', token: admin });
    check('10 deleting a blocked customer: 409', del.status === 409, del.status);
    const newPhone = randPhone();
    const ph = await api(`/api/customers/${c9.id}`, { method: 'PUT', token: admin, body: { phone: newPhone } });
    check('10 phone change accepted', ph.status === 200, ph.status);
    const viaNew = await login(newPhone);
    const denyNew = await place(viaNew);
    check('10 the new number is blocked too', denyNew.status === 403 && denyNew.data?.code === 'CUSTOMER_BLOCKED', `${denyNew.status} ${denyNew.data?.code}`);
    const viaOld = await login(c9.phone);
    const denyOld = await place(viaOld);
    check('10 a new account on the old number is blocked', denyOld.status === 403 && denyOld.data?.code === 'CUSTOMER_BLOCKED', `${denyOld.status} ${denyOld.data?.code}`);
    // Telegram: the block follows the Telegram account through number changes A -> B -> C.
    // Needs the webhook secret of the LOCAL worker in the env (TELEGRAM_WEBHOOK_SECRET); it is never printed.
    const tgSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (!tgSecret) {
      console.log('SKIP  10 Telegram A -> B -> C: set TELEGRAM_WEBHOOK_SECRET (the local worker\'s webhook secret) to run it');
    } else {
      const chat = 7_000_000_000 + Math.floor(Math.random() * 900_000_000);
      let updateId = Date.now();
      const contact = async phone => {
        const res = await fetch(`${BASE_URL}/webhook/telegram`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': tgSecret },
          body: JSON.stringify({ update_id: updateId++, message: { message_id: 1, chat: { id: chat }, from: { id: chat, first_name: 'QA' }, contact: { user_id: chat, phone_number: phone } } }),
        });
        return res.status;
      };
      const pA = randPhone();
      const pB = randPhone();
      const pC = randPhone();
      const custA = await login(pA);
      const s1 = await contact(pA);
      check('10 Telegram: the webhook accepts the update (secret matches)', s1 === 200, s1);
      if (s1 === 200) {
        const blockA = await api(`/api/customers/${custA.id}`, { method: 'PATCH', token: admin, body: { isBlocked: true } });
        check('10 Telegram: customer A (linked to the chat) is blocked', blockA.status === 200, blockA.status);
        const s2 = await contact(pB); // the same Telegram account now shares number B
        const s3 = await contact(pC); // and then number C
        check('10 Telegram: the account moved to B and then C', s2 === 200 && s3 === 200, `${s2}/${s3}`);
        const custB = await login(pB);
        const custC = await login(pC);
        const denyB = await place(custB);
        const denyC = await place(custC);
        check('10 Telegram: number B is blocked', denyB.status === 403 && denyB.data?.code === 'CUSTOMER_BLOCKED', `${denyB.status} ${denyB.data?.code}`);
        check('10 Telegram: number C is blocked after A -> B -> C', denyC.status === 403 && denyC.data?.code === 'CUSTOMER_BLOCKED', `${denyC.status} ${denyC.data?.code}`);
        for (const c of [custC, custB, custA]) await api(`/api/customers/${c.id}`, { method: 'PATCH', token: admin, body: { isBlocked: false } });
        const freeC = await place(custC);
        check('10 Telegram: unblocking C lets it order again', freeC.status === 200, `${freeC.status} ${freeC.data?.error || ''}`);
      }
    }

    // ------------------------------------------------ 11. input and permission checks, audit rows
    const strBool = await api(`/api/customers/${c9.id}`, { method: 'PATCH', token: admin, body: { isBlocked: 'false' } });
    check('11 isBlocked "false" (string): 400', strBool.status === 400, strBool.status);
    const byCustomer = await api(`/api/customers/${c9.id}`, { method: 'PATCH', token: viaNew.token, body: { isBlocked: false } });
    check('11 a customer cannot unblock: 403', byCustomer.status === 403 || byCustomer.status === 401, byCustomer.status);
    await api(`/api/customers/${c9.id}`, { method: 'PATCH', token: admin, body: { isBlocked: true } }); // repeat: no error, no second row
    check('11 one audit row for the block', (await auditCount('Mijoz bloklandi', c9.id)) === 1, String(await auditCount('Mijoz bloklandi', c9.id)));
    const unb = await api(`/api/customers/${c9.id}`, { method: 'PATCH', token: admin, body: { isBlocked: false } });
    check('11 unblock accepted', unb.status === 200, unb.status);
    check('11 one audit row for the unblock', (await auditCount('Mijoz blokdan chiqarildi', c9.id)) === 1);
    const okAgain = await place(viaNew);
    check('9  after unblocking the order is accepted (both numbers)', okAgain.status === 200, `${okAgain.status} ${okAgain.data?.error || ''}`);
    const okOld = await place(viaOld);
    check('9  and on the old number too', okOld.status === 200, `${okOld.status} ${okOld.data?.error || ''}`);

    // ------------------------------------------------ 12. nothing can be deleted
    const logsBefore = ((await api('/api/audit-logs', { token: admin })).data || []).length;
    const delOrder = await api(`/api/orders/${liveId}`, { method: 'DELETE', token: admin });
    check('12 DELETE order: 405 with Allow', delOrder.status === 405 && /PATCH/.test(delOrder.allow || ''), `${delOrder.status} ${delOrder.allow}`);
    const stillThere = await api('/api/orders', { token: admin });
    check('12 the order is still there', JSON.stringify(stillThere.data).includes(liveId));
    const delLogs = await api('/api/audit-logs', { method: 'DELETE', token: admin });
    const logsAfter = ((await api('/api/audit-logs', { token: admin })).data || []).length;
    check('12 DELETE audit log: 405 and the records stay', delLogs.status === 405 && logsAfter >= logsBefore, `${delLogs.status} ${logsBefore}->${logsAfter}`);

    // ------------------------------------------------ 13. Russian text on every new code
    const codesSeen = new Set(rejections.map(x => x.data.code));
    check('13 all three codes were produced', ['MAINTENANCE', 'BRANCH_CLOSED', 'CUSTOMER_BLOCKED'].every(c => codesSeen.has(c)), [...codesSeen].join(','));
    check('13 MIN_ORDER is never produced', !codesSeen.has('MIN_ORDER'), [...codesSeen].join(','));
    check('13 errorRu is present on every rejection', rejections.every(x => typeof x.data.errorRu === 'string' && x.data.errorRu.length > 5), `${rejections.length} rejections`);

    // ------------------------------------------------ 14. delivery needs a map point or a typed address
    const c14 = await newCustomer();
    const pinOnly = await place(c14, { address: '', lat: 40.5847, lng: 71.0425 });
    check('14 point without address: accepted, address made from the point', pinOnly.status === 200 && String(pinOnly.data?.order?.address).startsWith('Xaritadagi nuqta ('), `${pinOnly.status} ${pinOnly.data?.order?.address || pinOnly.data?.error}`);
    const nothing = await place(c14, { address: '' });
    check('14 no point and no address: 400', nothing.status === 400, `${nothing.status} ${nothing.data?.error || ''}`);
    const textOnly = await place(c14, { address: 'Test manzil 14' });
    check('14 address without point: accepted', textOnly.status === 200, `${textOnly.status} ${textOnly.data?.error || ''}`);
  } finally {
    // cancel the test orders (they cannot be deleted), then remove the temporary data
    for (const id of createdOrders) {
      await api(`/api/orders/${id}`, { method: 'PATCH', token: admin, body: { status: 'cancelled', cancelReason: 'order_rules_test' } }).catch(() => {});
    }
    for (const id of promoIds) await api(`/api/promos/${id}`, { method: 'DELETE', token: admin }).catch(() => {});
    await api(`/api/products/${productId}`, { method: 'DELETE', token: admin }).catch(() => {});
    await api(`/api/branches/${branchId}`, { method: 'DELETE', token: admin }).catch(() => {});
    await shop.restore();
  }

  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll order rules passed');
  process.exit(failures ? 1 : 0);
}

main().catch(async e => {
  console.error('ERROR:', e.message);
  await shop?.restore().catch(() => {});
  process.exit(2);
});
