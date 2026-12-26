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

async function main() {
  console.log('Target:', BASE_URL, '\n');
  const admin = await staffLogin('admin');
  const kitchen = await staffLogin('restaurant');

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

  // cleanup: remove the test promo (orders stay in the local DB)
  await api(`/api/promos/${promoId}`, { method: 'DELETE', token: admin });

  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch(err => {
  console.error('Test error:', err.message);
  process.exit(1);
});
