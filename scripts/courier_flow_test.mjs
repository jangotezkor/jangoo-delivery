// Courier / order-status rules against the LOCAL worker.
//
//   node scripts/courier_flow_test.mjs                 # http://localhost:8787
//
// Needs the local worker with OTP_DEV_MODE=true. Staff logins come from the env (QA_ADMIN_LOGIN,
// QA_ADMIN_PASS, QA_REST_LOGIN, QA_REST_PASS, QA_COURIER_LOGIN, QA_COURIER_PASS) or from the table in
// scripts/local-test-accounts.md. No password is stored in this file. Each role logs in ONCE and the
// token is reused for the whole run (staff login is rate limited: on 429 the script stops with a message).
// It creates test orders, one extra courier account and one test product in the LOCAL database only.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { openShop } from './lib/open-shop.mjs';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:8787').replace(/\/+$/, '');
const host = new URL(BASE_URL).hostname;
if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(host)) {
  console.error(`Refusing to run against "${host}": this test only runs against localhost.`);
  process.exit(2);
}

const doc = {};
try {
  const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'local-test-accounts.md'), 'utf8');
  for (const m of text.matchAll(/\|\s*(admin|restaurant|courier)\s*\|\s*`([^`]+)`\s*\|\s*`([^`]+)`/g)) doc[m[1]] = { login: m[2], pass: m[3] };
} catch {
  /* no file: rely on env */
}
const creds = {
  admin: { login: process.env.QA_ADMIN_LOGIN || doc.admin?.login, pass: process.env.QA_ADMIN_PASS || doc.admin?.pass },
  restaurant: { login: process.env.QA_REST_LOGIN || doc.restaurant?.login, pass: process.env.QA_REST_PASS || doc.restaurant?.pass },
  courier: { login: process.env.QA_COURIER_LOGIN || doc.courier?.login, pass: process.env.QA_COURIER_PASS || doc.courier?.pass },
};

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
  return { status: res.status, data };
}

async function login(login, pass, label) {
  if (!login || !pass) throw new Error(`No ${label} login: set the QA_* env vars or scripts/local-test-accounts.md`);
  const r = await api('/api/auth/staff-login', { method: 'POST', body: { login, pass } });
  if (r.status === 429) throw new Error(`Staff login is rate limited (429: ${r.data?.error || ''}). Wait for the limit to expire and run again; this script does not work around it.`);
  if (!r.data?.token) throw new Error(`${label} login failed (${r.status})`);
  return r.data.token;
}

let shop = null;

async function main() {
  console.log('Target:', BASE_URL, '\n');
  const admin = await login(creds.admin.login, creds.admin.pass, 'admin');
  shop = await openShop({ baseUrl: BASE_URL, adminToken: admin });
  const kitchen = await login(creds.restaurant.login, creds.restaurant.pass, 'restaurant');
  const c1 = await login(creds.courier.login, creds.courier.pass, 'courier');

  // a second courier (local database only); its token comes from the one login
  const c2login = `qa_c2_${Date.now().toString(36)}`;
  const c2pass = `Qa-${Math.random().toString(36).slice(2)}-Zz9`;
  const mk = await api('/api/staff', { method: 'POST', token: admin, body: { role: 'courier', login: c2login, pass: c2pass, name: 'QA Courier Two', phone: '+998900000002', isActive: true } });
  check('second courier created', mk.status === 200, mk.status);
  const c2id = mk.data?.staff?.id;
  const c2 = await login(c2login, c2pass, 'second courier');

  const phone = `+99890${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`;
  const sent = await api('/api/auth/send-otp', { method: 'POST', body: { phone } });
  if (!sent.data?.demoCode) throw new Error('send-otp gave no demoCode: start the local worker with OTP_DEV_MODE=true');
  const v = await api('/api/auth/verify-otp', { method: 'POST', body: { phone, code: sent.data.demoCode, name: 'Flow Test' } });
  const cust = v.data?.token || v.data?.user?.token;
  const prod = ((await api('/api/products')).data || []).find(p => p.inStock !== false && p.price > 0);
  if (!cust || !prod) throw new Error('No customer session or no product in stock');

  const key = () => `flw${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
  const mkOrder = deliveryType =>
    api('/api/orders', {
      method: 'POST',
      token: cust,
      headers: { 'Idempotency-Key': key() },
      body: { items: [{ product: { id: prod.id }, quantity: 1 }], deliveryType, address: "Test <img src=x onerror=alert(1)> ko'cha 1", paymentMethod: 'cash', branchId: 'b-buv-markaz', customerName: 'Flow <b>Test</b>' },
    });
  const patch = (id, token, body) => api(`/api/orders/${id}`, { method: 'PATCH', token, body });
  const list = async t => (await api('/api/orders', { token: t })).data || [];
  // Only the customer sees the delivery code; a courier needs it to complete
  const codeOf = async id => (await list(cust)).find(o => o.id === id)?.deliveryCode;
  const readyOrder = async (type = 'delivery') => {
    const id = (await mkOrder(type)).data.orderId;
    await patch(id, kitchen, { status: 'cooking' });
    await patch(id, kitchen, { status: 'ready' });
    return id;
  };

  // ---------------------------------------------------------------- basic rules
  const del = (await mkOrder('delivery')).data.orderId;
  const pick = (await mkOrder('pickup')).data.orderId;
  let l1 = await list(c1);
  check('courier does not see received orders', !l1.some(o => o.id === del));
  await patch(del, kitchen, { status: 'cooking' });
  check('courier sees a cooking delivery order', (await list(c1)).some(o => o.id === del));
  const early = await patch(del, c1, { status: 'delivering' });
  check('courier cannot take a cooking order', early.status === 403, `${early.status} ${early.data?.error}`);
  await patch(del, kitchen, { status: 'ready' });
  await patch(pick, kitchen, { status: 'cooking' });
  await patch(pick, kitchen, { status: 'ready' });
  check('pickup order hidden from courier', !(await list(c1)).some(o => o.id === pick));
  const pk = await patch(pick, admin, { status: 'delivering' });
  check('pickup -> delivering refused even for admin', pk.status === 403, pk.status);

  const [r1, r2] = await Promise.all([patch(del, c1, { status: 'delivering' }), patch(del, c2, { status: 'delivering' })]);
  check('race: exactly one courier wins, the other gets 409', [r1.status, r2.status].sort().join() === '200,409', `${r1.status}/${r2.status}`);
  const winner = r1.status === 200 ? { t: c1, o: c2 } : { t: c2, o: c1 };
  const again = await patch(del, winner.t, { status: 'delivering' });
  check('winner repeating the take is alreadyApplied', again.status === 200 && again.data?.alreadyApplied === true, again.status);
  check("other courier cannot complete someone else's order", (await patch(del, winner.o, { status: 'completed' })).status === 403);
  check('other courier cannot cancel it', (await patch(del, winner.o, { status: 'cancelled' })).status === 403);
  check('loser does not see it', !(await list(winner.o)).some(o => o.id === del));
  const mine = (await list(winner.t)).find(o => o.id === del);
  check('winner sees courier fields, isPaid and statusTimes', mine && mine.courierId && mine.courierName && mine.isPaid === false && mine.statusTimes);
  const before = (await api('/api/courier/stats', { token: winner.t })).data;
  check('winner completes', (await patch(del, winner.t, { status: 'completed', deliveryCode: await codeOf(del) })).status === 200);
  const after = (await api('/api/courier/stats', { token: winner.t })).data;
  check('stats: count +1 and earnings grow by the frozen payout', after.todayCount === before.todayCount + 1 && after.todayEarnings > before.todayEarnings);
  check('stats rejects customer and anonymous', (await api('/api/courier/stats', { token: cust })).status === 403 && (await api('/api/courier/stats')).status === 401);
  const adminView = (await list(admin)).find(o => o.id === del);
  check('admin sees the frozen payout', typeof adminView.courierPayout === 'number' && adminView.courierPayout > 0);
  const custView = (await list(cust)).find(o => o.id === del);
  check('customer view has no courier details', custView && !['courierId', 'courierName', 'courierPhone', 'courierPayout', 'isPaid'].some(k => k in custView));
  const guest = (await api(`/api/orders?ids=${del}`)).data;
  check('guest view has no courier details', guest[0] && !('courierName' in guest[0]));

  // ---------------------------------------------------------------- review fixes 1-4
  // 1. a ready order that already has a courier can still be taken by THAT courier (and only by him)
  const assigned = await readyOrder();
  check('admin assigns a real courier', (await patch(assigned, admin, { courierId: c2id, courierName: 'FAKE' })).status === 200);
  const aView = (await list(admin)).find(o => o.id === assigned);
  check('assigned name comes from the account, not the request', aView.courierId === c2id && aView.courierName === 'QA Courier Two');
  check('other courier cannot take an order assigned to someone else (409)', (await patch(assigned, c1, { status: 'delivering' })).status === 409);
  check('the assigned courier can take his ready order', (await patch(assigned, c2, { status: 'delivering' })).status === 200);
  // assigned while still cooking, then moved forward by the admin: the courier stays
  const preAssigned = await readyOrder();
  await patch(preAssigned, admin, { status: 'cooking' });
  await patch(preAssigned, admin, { courierId: c2id });
  await patch(preAssigned, admin, { status: 'ready' });
  check('a courier assigned in advance stays when the admin moves the order forward', (await list(admin)).find(o => o.id === preAssigned)?.courierId === c2id);
  check('admin assign of an unknown courier is 400', (await patch(await readyOrder(), admin, { courierId: 'no-such' })).status === 400);
  // admin sends a delivering order back to ready: the courier is released and anybody can take it
  check('admin sends a delivering order back to ready', (await patch(assigned, admin, { status: 'ready' })).status === 200);
  const freed = (await list(admin)).find(o => o.id === assigned);
  check('courier fields cleared after going back to ready', !freed.courierId && !freed.courierName && freed.courierPayout === undefined);
  check('another courier can now take it', (await patch(assigned, c1, { status: 'delivering' })).status === 200);

  // 2. a delivering order without courier_id (admin pressed "delivering") is visible and can be finished
  const legacy = await readyOrder();
  check('admin sets delivering without a courier', (await patch(legacy, admin, { status: 'delivering' })).status === 200);
  check('courier sees a delivering order that has no courier yet', (await list(c1)).some(o => o.id === legacy));
  check('and can complete it', (await patch(legacy, c1, { status: 'completed', deliveryCode: await codeOf(legacy) })).status === 200);

  // 3. a repeated cancel does not rewrite who / why
  const cancelMe = (await mkOrder('delivery')).data.orderId;
  const byCustomer = await patch(cancelMe, cust, { status: 'cancelled', cancelReason: 'mijoz sababi', cancelledBy: 'customer' });
  check('customer cancels', byCustomer.status === 200, byCustomer.status);
  const second = await patch(cancelMe, kitchen, { status: 'cancelled', cancelReason: 'oshxona sababi' });
  check('repeated cancel is accepted as already applied', second.status === 200 && second.data?.alreadyApplied === true, second.status);
  const cView = (await list(admin)).find(o => o.id === cancelMe);
  check('cancelled_by and the reason are unchanged', cView.cancelledBy === 'customer' && cView.cancelReason === 'mijoz sababi', `${cView.cancelledBy}/${cView.cancelReason}`);
  const courierRepeat = await patch(cancelMe, c1, { status: 'cancelled' });
  check('a courier repeating a cancel changes nothing', courierRepeat.status === 200 || courierRepeat.status === 403, courierRepeat.status);
  const cView2 = (await list(admin)).find(o => o.id === cancelMe);
  check('still unchanged after the courier call', cView2.cancelledBy === 'customer');

  // 4. a courier cannot edit notes or send a status-less PATCH
  const noteOrder = await readyOrder();
  check('courier note edit is 403', (await patch(noteOrder, c1, { note: 'hacked' })).status === 403);
  check('courier PATCH without a status is 403', (await patch(noteOrder, c1, {})).status === 403);
  check('courier note together with a status is 403', (await patch(noteOrder, c1, { status: 'delivering', note: 'x' })).status === 403);
  check('note was not changed', ((await list(admin)).find(o => o.id === noteOrder).note || '') !== 'hacked');

  // ---------------------------------------------------------------- messages, validation
  const bad = await patch(noteOrder, kitchen, { status: 'cooking' });
  check('transition error uses Uzbek status names', bad.status === 403 && /Tayyor/.test(bad.data?.error || '') && !/ready|cooking/.test(bad.data?.error || ''), bad.data?.error);

  // auto-dispatch: nobody live => nothing changes and the note stays
  const ad0 = await readyOrder();
  await patch(ad0, admin, { note: 'mijoz izohi' });
  const adNone = await api('/api/orders/auto-dispatch', { method: 'POST', token: admin });
  const d0 = (await list(admin)).find(o => o.id === ad0);
  check('auto-dispatch without a live courier changes nothing', adNone.data.assigned === 0 && d0.status === 'ready' && d0.note === 'mijoz izohi', adNone.data?.reason);
  await api('/api/courier/location', { method: 'POST', token: c2, body: { lat: 40.58, lng: 71.04, status: 'available' } });
  const adLive = await api('/api/orders/auto-dispatch', { method: 'POST', token: admin });
  const d0b = (await list(admin)).find(o => o.id === ad0);
  check('auto-dispatch with a live courier assigns and keeps the note', adLive.data.assigned >= 1 && d0b.status === 'delivering' && d0b.courierId === c2id && d0b.note === 'mijoz izohi');

  const put = await api(`/api/staff/${c2id}`, { method: 'PUT', token: admin, body: { name: 'QA Courier Two', role: 'courier', phone: '+998900000002' } });
  const still = await api('/api/auth/session', { token: c2 });
  check('an unchanged staff PUT keeps the session', put.status === 200 && still.status === 200, `${put.status}/${still.status}`);

  check('product price 0 rejected', (await api('/api/products', { method: 'POST', token: admin, body: { id: 'zz-test-0', titleUz: 'x', price: 0 } })).status === 400);
  check('category with an empty name rejected', (await api('/api/categories', { method: 'POST', token: admin, body: { id: 'zz-cat', nameUz: '  ' } })).status === 400);
  // a rejected price must not leave a half-saved change behind
  const pid = `zz-test-${Date.now().toString(36)}`;
  await api('/api/products', { method: 'POST', token: admin, body: { id: pid, titleUz: 'QA tmp', price: 1000, inStock: true } });
  const half = await api(`/api/products/${pid}`, { method: 'PUT', token: admin, body: { titleUz: 'QA tmp', price: 0, inStock: false } });
  const prodNow = ((await api('/api/products')).data || []).find(p => p.id === pid);
  check('rejected price leaves in_stock untouched', half.status === 400 && prodNow?.inStock === true, `${half.status} ${prodNow?.inStock}`);
  await api(`/api/products/${pid}`, { method: 'DELETE', token: admin });

  await api(`/api/staff/${c2id}`, { method: 'DELETE', token: admin });
  await shop.restore();
  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch(async err => {
  console.error('Test error:', err.message);
  await shop?.restore().catch(() => {});
  process.exit(1);
});
