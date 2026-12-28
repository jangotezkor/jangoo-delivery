// Cancelled order gives its one-per-customer promo code back (LOCAL ONLY).
//
//   node scripts/promo_return_test.mjs                 # local worker on http://localhost:8787
//   BASE_URL=http://127.0.0.1:8787 node scripts/promo_return_test.mjs
//
// Needs the local worker started with OTP_DEV_MODE=true (send-otp then returns `demoCode`).
// Staff logins come from the env (QA_ADMIN_LOGIN / QA_ADMIN_PASS / QA_REST_LOGIN / QA_REST_PASS)
// or, if unset, from the table in scripts/local-test-accounts.md. No password is stored in this file.
// It creates test orders and one test promo code in the LOCAL database only.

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

function accountsFromDoc() {
  const out = {};
  try {
    const doc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'local-test-accounts.md'), 'utf8');
    for (const m of doc.matchAll(/\|\s*(admin|restaurant|courier)\s*\|\s*`([^`]+)`\s*\|\s*`([^`]+)`/g)) {
      out[m[1]] = { login: m[2], pass: m[3] };
    }
  } catch {
    /* no file: rely on env */
  }
  return out;
}
const doc = accountsFromDoc();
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

async function staffLogin(who) {
  const c = creds[who];
  if (!c?.login || !c?.pass) throw new Error(`No ${who} login: set the QA_* env vars or scripts/local-test-accounts.md`);
  const r = await api('/api/auth/staff-login', { method: 'POST', body: { login: c.login, pass: c.pass } });
  if (r.status === 429) throw new Error(`Staff login is rate limited (429: ${r.data?.error || ''}). Wait for the limit to expire and run again; this script does not work around it.`);
  if (!r.data?.token) throw new Error(`${who} login failed (${r.status})`);
  return r.data.token;
}

async function newCustomer() {
  const phone = `+99890${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`;
  const sent = await api('/api/auth/send-otp', { method: 'POST', body: { phone } });
  if (!sent.data?.demoCode) throw new Error('send-otp gave no demoCode: start the local worker with OTP_DEV_MODE=true');
  const v = await api('/api/auth/verify-otp', { method: 'POST', body: { phone, code: sent.data.demoCode, name: 'Promo Test' } });
  const token = v.data?.token || v.data?.user?.token;
  if (!token) throw new Error(`verify-otp failed (${v.status})`);
  return { phone, token };
}

let shop = null;

async function main() {
  console.log('Target:', BASE_URL, '\n');
  const loyalty = await loyaltyState(BASE_URL);
  console.log(`Loyalty: ${loyalty ? 'on' : 'off'}\n`);
  // While loyalty is off every account here has 0 coins and no order spends any
  const bal = n => (loyalty ? n : 0);
  const SPEND = bal(100);
  const admin = await staffLogin('admin');
  shop = await openShop({ baseUrl: BASE_URL, adminToken: admin });
  const kitchen = await staffLogin('restaurant');
  const courier = await staffLogin('courier');

  const products = (await api('/api/products')).data || [];
  const product = products.find(p => p.inStock !== false && Number(p.price) > 0);
  if (!product) throw new Error('No product in stock in the local database');

  // A fresh one-per-customer code, so used_count starts at 0 and nothing else touches it
  const promoId = `pr-test-${Date.now().toString(36)}`;
  const code = `PRT${Date.now().toString(36).toUpperCase()}`;
  const created = await api('/api/promos', {
    method: 'POST',
    token: admin,
    body: { id: promoId, code, discountType: 'percentage', discountValue: 10, minOrderAmount: 0, maxUses: 500, isActive: true, oncePerUser: true, descriptionUz: 'test' },
  });
  check('test promo created', created.status === 200, `status ${created.status}`);
  const used = async () => {
    const list = (await api('/api/promos', { token: admin })).data || [];
    return Number(list.find(p => p.id === promoId)?.usedCount);
  };

  const order = (token, key) =>
    api('/api/orders', {
      method: 'POST',
      token,
      headers: { 'Idempotency-Key': key },
      body: {
        items: [{ product: { id: product.id }, quantity: 1 }],
        deliveryType: 'pickup',
        paymentMethod: 'cash',
        branchId: 'b-buv-markaz',
        promoCode: code,
        customerName: 'Promo Test',
      },
    });
  const key = () => `prt${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
  const cancelByKitchen = id => api(`/api/orders/${id}`, { method: 'PATCH', token: kitchen, body: { status: 'cancelled', cancelReason: 'test' } });

  const alice = await newCustomer();
  const bob = await newCustomer();

  // 1. Customer cancels: the code works again
  const a1 = await order(alice.token, key());
  check('first order with the promo is accepted', a1.status === 200 && a1.data?.orderId, `status ${a1.status}`);
  check('used_count is 1 after the order', (await used()) === 1);
  const a2 = await order(alice.token, key());
  check('second order with the same promo is refused (409)', a2.status === 409, `status ${a2.status}`);
  const c1 = await api(`/api/orders/${a1.data.orderId}`, { method: 'PATCH', token: alice.token, body: { status: 'cancelled', cancelReason: 'test', cancelledBy: 'customer' } });
  check('customer cancels the order', c1.status === 200, `status ${c1.status}`);
  check('used_count back to 0 after the customer cancel', (await used()) === 0);
  const a3 = await order(alice.token, key());
  check('promo works again after the cancel', a3.status === 200 && a3.data?.orderId, `status ${a3.status}`);

  // 2. Kitchen cancels: the code comes back as well
  const k1 = await cancelByKitchen(a3.data.orderId);
  check('kitchen cancels the order', k1.status === 200, `status ${k1.status}`);
  check('used_count back to 0 after the kitchen cancel', (await used()) === 0);
  const a4 = await order(alice.token, key());
  check('promo works again after the kitchen cancel', a4.status === 200 && a4.data?.orderId, `status ${a4.status}`);

  // 3. Cancelling twice must not return the code twice (bob keeps one use)
  const b1 = await order(bob.token, key());
  check("second customer's order accepted", b1.status === 200 && b1.data?.orderId, `status ${b1.status}`);
  check('used_count is 2 (alice + bob)', (await used()) === 2);
  const k2 = await cancelByKitchen(a4.data.orderId);
  const k3 = await cancelByKitchen(a4.data.orderId);
  check('repeated cancel is harmless', k2.status === 200 && k3.status === 200, `${k2.status}/${k3.status}`);
  check("used_count is 1 (only alice's use returned, once)", (await used()) === 1);

  // 4. Completed order keeps the redemption
  for (const status of ['cooking', 'ready', 'completed']) {
    const r = await api(`/api/orders/${b1.data.orderId}`, { method: 'PATCH', token: kitchen, body: { status } });
    if (r.status !== 200) check(`kitchen moves the pickup order to ${status}`, false, `status ${r.status}`);
  }
  check('completed order does not return the promo', (await used()) === 1);
  const b2 = await order(bob.token, key());
  check('promo still refused for the customer whose order was completed (409)', b2.status === 409, `status ${b2.status}`);

  // =====================================================================
  // Reopening a cancelled order (admin, confirmed with reopen:true)
  // =====================================================================
  const extraPromos = [];
  const mkPromo = async ({ oncePerUser = true, maxUses = 500 } = {}) => {
    const id = `pr-test-${Math.random().toString(36).slice(2, 9)}`;
    const c = `PRT${Math.random().toString(36).slice(2, 9).toUpperCase()}`;
    await api('/api/promos', {
      method: 'POST', token: admin,
      body: { id, code: c, discountType: 'percentage', discountValue: 10, minOrderAmount: 0, maxUses, isActive: true, oncePerUser, descriptionUz: 'test' },
    });
    extraPromos.push(id);
    const usedOf = async () => Number(((await api('/api/promos', { token: admin })).data || []).find(p => p.id === id)?.usedCount);
    return { id, code: c, used: usedOf };
  };
  const mkCustomer = async coins => {
    const c = await newCustomer();
    const me = (await api('/api/auth/me', { token: c.token })).data?.user;
    c.id = me?.id;
    // New accounts start with a welcome balance: set the exact balance the case needs
    if (coins !== undefined && loyalty) {
      const have = Number(me?.coins) || 0;
      if (have !== coins) await api(`/api/customers/${c.id}`, { method: 'PATCH', token: admin, body: { coinsDelta: coins - have } });
    }
    c.coins = async () => Number((await api('/api/auth/me', { token: c.token })).data?.user?.coins);
    return c;
  };
  const place = (token, promoCode, coinsUsed = 0) =>
    api('/api/orders', {
      method: 'POST', token, headers: { 'Idempotency-Key': key() },
      body: { items: [{ product: { id: product.id }, quantity: 1 }], deliveryType: 'pickup', paymentMethod: 'cash', branchId: 'b-buv-markaz', promoCode, coinsUsed, customerName: 'Promo Test' },
    });
  const reopen = (id, status = 'cooking') => api(`/api/orders/${id}`, { method: 'PATCH', token: admin, body: { status, reopen: true } });
  const orderRow = async id => ((await api('/api/orders', { token: admin })).data || []).find(o => o.id === id);

  // 1. order with code -> cancel -> reopen: redemption is back, used_count +1
  const P1 = await mkPromo();
  const cu1 = await mkCustomer();
  const o1 = await place(cu1.token, P1.code);
  await cancelByKitchen(o1.data.orderId);
  check('R1 used_count is 0 after the cancel', (await P1.used()) === 0);
  const r1 = await reopen(o1.data.orderId);
  check('R1 admin reopens the cancelled order', r1.status === 200, `status ${r1.status} ${r1.data?.error || ''}`);
  check('R1 used_count is 1 again', (await P1.used()) === 1);
  check('R1 order is active again', (await orderRow(o1.data.orderId))?.status === 'cooking');
  check('R1 same customer cannot use the code again (409)', (await place(cu1.token, P1.code)).status === 409);

  // 2. cancel, code used on a second order -> reopening the first is refused, nothing changes
  const P2 = await mkPromo();
  const cu2 = await mkCustomer(1000);
  const o2 = await place(cu2.token, P2.code, SPEND);
  await cancelByKitchen(o2.data.orderId);
  const o2b = await place(cu2.token, P2.code);
  check('R2 customer used the code on a second order', o2b.status === 200, `status ${o2b.status}`);
  const coinsBefore = await cu2.coins();
  const usedBefore = await P2.used();
  const r2 = await reopen(o2.data.orderId);
  check('R2 reopen refused (409) with the promo reason', r2.status === 409 && /promokodni boshqa buyurtmada/.test(r2.data?.error || ''), `${r2.status} ${r2.data?.error || ''}`);
  check('R2 order still cancelled, coins and used_count unchanged', (await orderRow(o2.data.orderId))?.status === 'cancelled' && (await cu2.coins()) === coinsBefore && (await P2.used()) === usedBefore);

  // 3. limit reached / code deactivated / code deleted
  const P3 = await mkPromo({ maxUses: 1 });
  const cu3a = await mkCustomer();
  const cu3b = await mkCustomer();
  const o3 = await place(cu3a.token, P3.code);
  await cancelByKitchen(o3.data.orderId);
  await place(cu3b.token, P3.code); // takes the only use
  const r3 = await reopen(o3.data.orderId);
  check('R3 limit reached: 409', r3.status === 409 && /limiti tugagan/.test(r3.data?.error || ''), `${r3.status} ${r3.data?.error || ''}`);
  const P4 = await mkPromo();
  const cu4 = await mkCustomer();
  const o4 = await place(cu4.token, P4.code);
  await cancelByKitchen(o4.data.orderId);
  await api(`/api/promos/${P4.id}`, { method: 'PATCH', token: admin, body: { isActive: false } });
  const r4 = await reopen(o4.data.orderId);
  check('R3 deactivated code: 409', r4.status === 409 && /faol emas/.test(r4.data?.error || ''), `${r4.status} ${r4.data?.error || ''}`);
  const P5 = await mkPromo();
  const cu5 = await mkCustomer();
  const o5 = await place(cu5.token, P5.code);
  await cancelByKitchen(o5.data.orderId);
  await api(`/api/promos/${P5.id}`, { method: 'DELETE', token: admin });
  const r5 = await reopen(o5.data.orderId);
  check('R3 deleted code: 409', r5.status === 409 && /faol emas/.test(r5.data?.error || ''), `${r5.status} ${r5.data?.error || ''}`);

  // 4. coins: taken once when the balance covers them, refused (nothing touched) when 1 short
  const cu6 = await mkCustomer(1000);
  const P6 = await mkPromo();
  if (!loyalty) {
    const gift = await api(`/api/customers/${cu6.id}`, { method: 'PATCH', token: admin, body: { coinsDelta: 100 } });
    check('R4 loyalty off: giving a bonus is 409, balance stays 0', gift.status === 409 && gift.data?.code === 'LOYALTY_DISABLED' && (await cu6.coins()) === 0, `status ${gift.status}`);
  } else {
  const o6 = await place(cu6.token, P6.code, 100);
  check('R4 coins were spent on the order', (await cu6.coins()) === 900, String(await cu6.coins()));
  await cancelByKitchen(o6.data.orderId);
  check('R4 coins came back on cancel', (await cu6.coins()) === 1000);
  await api(`/api/customers/${cu6.id}`, { method: 'PATCH', token: admin, body: { coinsDelta: -901 } }); // 99 left
  const r6 = await reopen(o6.data.orderId);
  check('R4 one coin short: 409', r6.status === 409 && /J-Coin yetarli emas/.test(r6.data?.error || ''), `${r6.status} ${r6.data?.error || ''}`);
  check('R4 refusal changed nothing (balance 99, promo still free, order cancelled)', (await cu6.coins()) === 99 && (await P6.used()) === 0 && (await orderRow(o6.data.orderId))?.status === 'cancelled');
  await api(`/api/customers/${cu6.id}`, { method: 'PATCH', token: admin, body: { coinsDelta: 1 } });
  const r6b = await reopen(o6.data.orderId);
  check('R4 enough coins: reopened, balance 0', r6b.status === 200 && (await cu6.coins()) === 0, `${r6b.status} coins ${await cu6.coins()}`);
  }

  // 5. two reopens at once: one real change, one "already applied"; coins and use taken once
  const cu7 = await mkCustomer(1000);
  const P7 = await mkPromo();
  const o7 = await place(cu7.token, P7.code, SPEND);
  await cancelByKitchen(o7.data.orderId);
  const both = await Promise.all([reopen(o7.data.orderId), reopen(o7.data.orderId)]);
  const applied = both.filter(r => r.status === 200 && !r.data?.alreadyApplied).length;
  check('R5 parallel reopens: exactly one real change, both answered 200', both.every(r => r.status === 200) && applied === 1, both.map(r => `${r.status}${r.data?.alreadyApplied ? 'a' : ''}`).join('/'));
  check(`R5 coins taken once (${bal(900)}), code counted once (1)`, (await cu7.coins()) === bal(900) && (await P7.used()) === 1, `coins ${await cu7.coins()} used ${await P7.used()}`);

  // 6. reopen and a new order with the same code at once: only one gets the code
  const cu8 = await mkCustomer();
  const P8 = await mkPromo();
  const o8 = await place(cu8.token, P8.code);
  await cancelByKitchen(o8.data.orderId);
  const [rr, nn] = await Promise.all([reopen(o8.data.orderId), place(cu8.token, P8.code)]);
  const winners = [rr.status === 200, nn.status === 200].filter(Boolean).length;
  check('R6 reopen vs new order with the same code: exactly one wins', winners === 1 && (await P8.used()) === 1, `reopen ${rr.status}, new ${nn.status}, used ${await P8.used()}`);

  // 7. cancel -> reopen -> cancel -> reopen: coins and used_count exact every time
  const cu9 = await mkCustomer(1000);
  const P9 = await mkPromo();
  const o9 = await place(cu9.token, P9.code, SPEND);
  let cycleOk = true;
  const expect = async (label, coins, used) => {
    const c = await cu9.coins();
    const u = await P9.used();
    if (c !== coins || u !== used) { cycleOk = false; console.log(`   cycle ${label}: coins ${c} (want ${coins}), used ${u} (want ${used})`); }
  };
  await expect('placed', bal(900), 1);
  await cancelByKitchen(o9.data.orderId); await expect('cancel 1', bal(1000), 0);
  await reopen(o9.data.orderId); await expect('reopen 1', bal(900), 1);
  await cancelByKitchen(o9.data.orderId); await expect('cancel 2', bal(1000), 0);
  await reopen(o9.data.orderId); await expect('reopen 2', bal(900), 1);
  check('R7 cancel/reopen cycles keep coins and used_count exact', cycleOk);

  // 8. cancelled -> completed: coins taken first, cashback once, "completed" time is new
  const cu10 = await mkCustomer(1000);
  const o10 = await place(cu10.token, '', SPEND);
  await cancelByKitchen(o10.data.orderId);
  const t0 = Date.now();
  const r10 = await reopen(o10.data.orderId, 'completed');
  const afterOnce = await cu10.coins();
  const r10b = await reopen(o10.data.orderId, 'completed');
  const row10 = await orderRow(o10.data.orderId);
  check('R8 cancelled -> completed is accepted', r10.status === 200, `status ${r10.status} ${r10.data?.error || ''}`);
  check(loyalty ? 'R8 coins: 100 taken, cashback paid (balance above 900)' : 'R8 loyalty off: completed, balance unchanged', loyalty ? afterOnce > 900 : afterOnce === 0, String(afterOnce));
  check('R8 repeating it does not pay the cashback twice', r10b.status === 200 && (await cu10.coins()) === afterOnce);
  check('R8 "completed" time is new (not from before)', Number(row10?.statusTimes?.completed) >= t0 - 2000, String(row10?.statusTimes?.completed));

  // 9. protection against accidental reopening
  const cu11 = await mkCustomer();
  const o11 = await place(cu11.token, '');
  await cancelByKitchen(o11.data.orderId);
  const noFlag = await api(`/api/orders/${o11.data.orderId}`, { method: 'PATCH', token: admin, body: { status: 'cooking' } });
  check('R9 admin without the confirmation flag: 409', noFlag.status === 409, `status ${noFlag.status}`);
  const kReopen = await api(`/api/orders/${o11.data.orderId}`, { method: 'PATCH', token: kitchen, body: { status: 'cooking', reopen: true } });
  const cReopen = await api(`/api/orders/${o11.data.orderId}`, { method: 'PATCH', token: courier, body: { status: 'cooking', reopen: true } });
  check('R9 kitchen cannot reopen (403)', kReopen.status === 403, `status ${kReopen.status}`);
  check('R9 courier cannot reopen (403)', cReopen.status === 403, `status ${cReopen.status}`);
  check('R9 order is still cancelled', (await orderRow(o11.data.orderId))?.status === 'cancelled');
  console.log('NOTE  R9 bot button: not tested here (needs a Telegram update); the bot never passes allowReopen.');

  // 10. no promo, no coins: plain reopen; a reusable code's counter is not touched
  const r11 = await reopen(o11.data.orderId);
  check('R10 order without promo/coins reopens normally', r11.status === 200 && (await orderRow(o11.data.orderId))?.status === 'cooking', `status ${r11.status}`);
  const P12 = await mkPromo({ oncePerUser: false });
  const cu12 = await mkCustomer();
  const o12 = await place(cu12.token, P12.code);
  const u12a = await P12.used();
  await cancelByKitchen(o12.data.orderId);
  const u12b = await P12.used();
  await reopen(o12.data.orderId);
  const u12c = await P12.used();
  check('R10 reusable code: used_count is the same after cancel and after reopen', u12a === 1 && u12b === 1 && u12c === 1, `${u12a}/${u12b}/${u12c}`);

  // cleanup: remove the test promos (orders stay in the local DB)
  for (const id of extraPromos) await api(`/api/promos/${id}`, { method: 'DELETE', token: admin });
  await api(`/api/promos/${promoId}`, { method: 'DELETE', token: admin });

  await shop.restore();
  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch(async err => {
  console.error('Test error:', err.message);
  await shop?.restore().catch(() => {});
  process.exit(1);
});
