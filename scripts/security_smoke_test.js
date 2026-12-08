// Security smoke test: checks that protected endpoints reject anonymous requests.
// Read-only against production (it never creates or changes data).
//
//   node scripts/security_smoke_test.js                      # local: wrangler dev on :8787
//   BASE_URL=https://jangoo-delivery.jangotezkor.workers.dev node scripts/security_smoke_test.js

const BASE_URL = process.env.BASE_URL || 'http://localhost:8787';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures++;
}

async function req(path, init = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  let body = null;
  try { body = await res.json(); } catch {}
  return { status: res.status, body, headers: res.headers };
}

async function main() {
  console.log('Target:', BASE_URL, '\n');

  const health = await req('/api/health');
  check('health is public', health.status === 200);
  check('security headers present', health.headers.get('x-content-type-options') === 'nosniff');

  // Admin-only endpoints must reject anonymous callers
  const adminOnly = [
    ['GET', '/api/staff'],
    ['GET', '/api/customers'],
    ['GET', '/api/audit-logs'],
    ['GET', '/api/admin/devops/stats'],
    ['GET', '/api/admin/devops/export'],
    ['POST', '/api/admin/devops/sql', { query: 'SELECT 1' }],
    ['POST', '/api/products', { id: 'x', titleUz: 'x' }],
    ['DELETE', '/api/products/does-not-exist'],
    ['POST', '/api/settings', {}],
    ['POST', '/api/orders/auto-dispatch', {}],
  ];
  for (const [method, path, body] of adminOnly) {
    const r = await req(path, { method, body: body ? JSON.stringify(body) : undefined });
    check(`${method} ${path} needs auth`, r.status === 401 || r.status === 403, `status ${r.status}`);
  }

  // A forged token must not work
  const forged = await req('/api/staff', { headers: { Authorization: 'Bearer adm_00000000-0000-0000-0000-000000000000' } });
  check('forged admin token rejected', forged.status === 401, `status ${forged.status}`);

  // Orders are not listed to anonymous users
  const orders = await req('/api/orders');
  check('anonymous order list is empty', orders.status === 200 && Array.isArray(orders.body) && orders.body.length === 0);

  // Leaked default passwords must not log in
  for (const [login, pass] of [['Jangoenter', 'Jangojony03'], ['kuryer_rustam', 'kuryer123'], ['rest_buvayda', 'jangoo123']]) {
    const r = await req('/api/auth/staff-login', { method: 'POST', body: JSON.stringify({ login, pass }) });
    check(`leaked password rejected for ${login}`, r.status === 401 || r.status === 429, `status ${r.status}`);
  }

  // OTP: arbitrary codes must not log in
  const otp = await req('/api/auth/verify-otp', { method: 'POST', body: JSON.stringify({ phone: '+998900000001', code: '1234' }) });
  check('OTP 1234 rejected', otp.status >= 400, `status ${otp.status}`);

  // Simulated payments are off in production
  const pay = await req('/api/payment/direct-process', { method: 'POST', body: JSON.stringify({ orderId: 'JG-NOPE', provider: 'click' }) });
  check('simulated payment disabled (or order missing)', pay.status === 503 || pay.status === 404, `status ${pay.status}`);

  // Telegram webhooks require the secret header
  const hook = await fetch(`${BASE_URL}/webhook/telegram`, { method: 'POST', body: '{}' });
  check('telegram webhook without secret rejected', hook.status === 403, `status ${hook.status}`);

  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
