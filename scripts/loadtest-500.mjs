#!/usr/bin/env node
// Local load test: N customers behind ONE shared IP (like mobile CGNAT) open the app,
// log in with OTP, place an order and poll their orders.
// LOCAL ONLY. Needs `wrangler dev --var OTP_DEV_MODE:true` (demoCode in the send-otp response)
// and users seeded with the phones below.
//   node scripts/loadtest-500.mjs [BASE=http://127.0.0.1:8787] [N=500]
//
// REQUIREMENT: the shop must accept orders before the run. The server rejects an order when the first branch is
// closed (hours, manual close, status not active), when maintenance mode is on, or when the cart is below the
// minimum order. Open the branch and set the minimum order to 0 (or low) first; this script does not change settings
// and stops with a clear message at the first 409 / 503 in phase 4.

const BASE = (process.argv[2] || 'http://127.0.0.1:8787').replace(/\/$/, '');
const N = Number(process.argv[3] || 500);
const SHARED_IP = '10.0.0.1';

const phoneOf = i => '+99890' + String(1000000 + i).slice(-7);

async function call(method, path, { body, token } = {}) {
  const headers = { 'cf-connecting-ip': SHARED_IP };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const t0 = performance.now();
  try {
    const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: res.status, ms: performance.now() - t0, json };
  } catch (e) {
    return { status: 'ERR', ms: performance.now() - t0, json: null, error: String(e) };
  }
}

function pct(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

function report(name, results) {
  const counts = {};
  for (const r of results) counts[r.status] = (counts[r.status] || 0) + 1;
  const ms = results.map(r => r.ms).sort((a, b) => a - b);
  console.log(
    `${name.padEnd(28)} n=${String(results.length).padEnd(5)} status=${JSON.stringify(counts)}  ` +
      `p50=${pct(ms, 50).toFixed(0)}ms p95=${pct(ms, 95).toFixed(0)}ms max=${(ms[ms.length - 1] || 0).toFixed(0)}ms`,
  );
}

const users = Array.from({ length: N }, (_, i) => ({ i, phone: phoneOf(i), code: null, token: null }));
console.log(`Load test: ${BASE}, ${N} users, shared IP ${SHARED_IP}\n`);

// 1) App open
const openPaths = ['/api/categories', '/api/products', '/api/branches', '/api/promos', '/api/settings', '/api/banners', '/api/stories'];
const t1 = performance.now();
const open = await Promise.all(users.map(() => Promise.all(openPaths.map(p => call('GET', p)))));
console.log(`Phase 1 wall time: ${(performance.now() - t1).toFixed(0)}ms`);
for (let k = 0; k < openPaths.length; k++) report(`1 GET ${openPaths[k]}`, open.map(r => r[k]));

const products = open.flat().find(r => r.status === 200 && Array.isArray(r.json) && r.json[0]?.price !== undefined)?.json || [];
const product = products.find(p => p.inStock !== false && p.inStock !== 0) || products[0];
const branches = open.map(r => r[2]).find(r => r.status === 200 && Array.isArray(r.json))?.json || [];
const branchId = branches[0]?.id;
console.log(`  product=${product?.id} branch=${branchId}\n`);

// 2) Send OTP
const sent = await Promise.all(users.map(u => call('POST', '/api/auth/send-otp', { body: { phone: u.phone } })));
sent.forEach((r, k) => (users[k].code = r.json?.demoCode || null));
report('2 POST send-otp', sent);
const firstErr2 = sent.find(r => r.status !== 200);
if (firstErr2) console.log('  first non-200:', firstErr2.status, JSON.stringify(firstErr2.json || firstErr2.error));

// 3) Verify OTP
const verified = await Promise.all(
  users.map(u => (u.code ? call('POST', '/api/auth/verify-otp', { body: { phone: u.phone, code: u.code, name: 'Test' } }) : Promise.resolve({ status: 'SKIP', ms: 0, json: null }))),
);
verified.forEach((r, k) => (users[k].token = r.json?.token || r.json?.user?.token || null));
report('3 POST verify-otp', verified);
const firstErr3 = verified.find(r => r.status !== 200 && r.status !== 'SKIP');
if (firstErr3) console.log('  first non-200:', firstErr3.status, JSON.stringify(firstErr3.json || firstErr3.error));
console.log(`  logged in: ${users.filter(u => u.token).length}/${N}\n`);

// 4) Create order
const orderBody = {
  items: [{ product: { id: product?.id }, quantity: 1 }],
  deliveryType: 'delivery',
  address: 'Test manzil',
  customerName: 'Test',
  branchId,
  paymentMethod: 'cash',
};
const ordered = await Promise.all(
  users.map(u => (u.token ? call('POST', '/api/orders', { body: orderBody, token: u.token }) : Promise.resolve({ status: 'SKIP', ms: 0, json: null }))),
);
report('4 POST /api/orders', ordered);
const firstErr4 = ordered.find(r => r.status !== 200 && r.status !== 201 && r.status !== 'SKIP');
if (firstErr4) console.log('  first non-2xx:', firstErr4.status, JSON.stringify(firstErr4.json || firstErr4.error));
const refused = ordered.find(r => r.status === 409 || r.status === 503);
if (refused) {
  console.error(`\nSTOP: the shop refused orders (${refused.status} ${refused.json?.code || ''}: ${refused.json?.error || ''}).`);
  console.error('Open the first branch, turn maintenance off and set the minimum order low, then run the load test again.');
  process.exit(1);
}
console.log('');

// 5) Poll orders, 3 rounds
for (let round = 1; round <= 3; round++) {
  const polled = await Promise.all(
    users.map(u => (u.token ? call('GET', '/api/orders', { token: u.token }) : Promise.resolve({ status: 'SKIP', ms: 0, json: null }))),
  );
  report(`5 GET /api/orders round ${round}`, polled);
}
