// Clearing the customer's order history, end to end against the real worker in miniflare (LOCAL ONLY).
//
//   node scripts/clear_history_test.mjs        (npm run test:history)
//
// Needs nothing running: in-memory database, fake Telegram (see scripts/lib/local-worker.mjs).
// Most orders are seeded with SQL; the API is used where a status change matters.

import { ACCOUNTS, SECRETS, runSqlFile, seedStaff, startLocalWorker } from './lib/local-worker.mjs';

let passed = 0;
let failures = 0;
function check(name, ok, detail = '') {
  if (ok) passed++;
  else failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail !== '' ? `  (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : ''}`);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ACTIVE = ['received', 'cooking', 'ready', 'delivering'];

let w;
const T = {}; // staff tokens
let seq = 0;
const next = () => ++seq;

// ------------------------------------------------------------------ helpers
const customerBodies = []; // every response to a customer or a guest
async function api(path, { method = 'GET', token, body, headers = {} } = {}) {
  const res = await w.fetch(path, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!Object.values(T).includes(token)) customerBodies.push(text);
  let data = null;
  try { data = JSON.parse(text); } catch { /* empty */ }
  return { status: res.status, data, headers: res.headers };
}
const sql = (q, ...args) => w.db.prepare(q).bind(...args);
const clearLimits = () => sql('DELETE FROM rate_limits').run();
const hiddenAt = async id => (await sql('SELECT customer_hidden_at AS h FROM orders WHERE id = ?', id).first())?.h;
const isHidden = async id => (await hiddenAt(id)) != null;

async function login(cred) {
  const r = await api('/api/auth/staff-login', { method: 'POST', body: cred });
  if (!r.data?.token) throw new Error(`staff login failed (${r.status})`);
  return r.data.token;
}

async function signIn(phone) {
  await clearLimits();
  const sent = await api('/api/auth/send-otp', { method: 'POST', body: { phone } });
  const v = await api('/api/auth/verify-otp', { method: 'POST', body: { phone, code: sent.data.demoCode, name: 'QA' } });
  return v.data.user.token;
}

/** A customer with a linked Telegram account and a session. */
async function customer() {
  const n = next();
  const phone = `+99890${String(1_000_000 + n)}`;
  const tg = 5_000_000 + n;
  const id = `u_qa${n}`;
  await sql('INSERT INTO users (id, phone, name, telegram_id, coins, token, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)', id, phone, 'QA', tg, `qa_${n}`, Date.now()).run();
  return { id, phone, tg, token: await signIn(phone) };
}

/** An order written straight into the database; newer calls give newer orders. */
async function seed(cust, status, { phone = cust.phone, customerPhone = cust.phone, userId = cust.id } = {}) {
  const n = next();
  const id = `JG-QA${String(1_000_000 + n)}`;
  const at = Date.now() - 600_000 + n;
  await sql(
    "INSERT INTO orders (id, date, items_json, subtotal, delivery_fee, discount, total, status, delivery_type, address, customer_name, customer_phone, branch_id, payment_method, phone, eta, created_at, user_id) VALUES (?, 'Bugun', '[]', 36000, 0, 0, 36000, ?, 'delivery', 'Test', 'QA', ?, 'b-buv-markaz', 'cash', ?, '30 daqiqa', ?, ?)",
    id, status, customerPhone, phone, at, userId,
  ).run();
  if (status === 'completed') await sql("INSERT INTO order_status_events (order_id, status, at) VALUES (?, 'completed', ?)", id, Date.now()).run();
  return id;
}

async function listIds(cust) {
  const r = await api('/api/orders', { token: cust.token });
  if (r.status !== 200) throw new Error(`list failed (${r.status})`);
  return r.data.map(o => o.id).sort();
}
const has = async (cust, id) => (await listIds(cust)).includes(id);

async function clear(cust, keepIds) {
  return api('/api/orders/clear-history', { method: 'POST', token: cust?.token ?? cust, body: keepIds === undefined ? undefined : { keepIds } });
}

async function patch(id, body) {
  const r = await api(`/api/orders/${id}`, { method: 'PATCH', token: T.admin, body });
  if (r.status !== 200) throw new Error(`patch ${id} ${JSON.stringify(body)} failed (${r.status} ${r.data?.error})`);
}

function placeOrder(cust, key, extra = {}) {
  return api('/api/orders', {
    method: 'POST',
    token: cust.token,
    headers: { 'Idempotency-Key': key },
    body: { items: [{ product: { id: 'lavash-1' }, quantity: 1 }], deliveryType: 'delivery', address: "Test ko'cha 1", paymentMethod: 'cash', branchId: 'b-buv-markaz', customerName: 'QA', ...extra },
  });
}

async function webhook(update) {
  const res = await w.fetch('/webhook/telegram', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': SECRETS.TELEGRAM_WEBHOOK_SECRET },
    body: JSON.stringify(update),
  });
  if (res.status !== 200) throw new Error(`webhook ${res.status}`);
}
/** The three ways to ask the bot for the order status; each returns the text it sent. */
async function botStatus(cust) {
  const chat = { id: cust.tg };
  const from = { id: cust.tg, first_name: 'QA' };
  const updates = {
    '/status': { message: { message_id: next(), chat, from, text: '/status' } },
    'Buyurtmalarim': { message: { message_id: next(), chat, from, text: '📦 Buyurtmalarim' } },
    cb_status: { callback_query: { id: `cb${next()}`, from, data: 'cb_status', message: { message_id: 7, chat } } },
  };
  const out = {};
  for (const [name, update] of Object.entries(updates)) {
    const start = w.tg.calls.length;
    await webhook({ update_id: 10_000 + next(), ...update });
    out[name] = w.tg.calls.slice(start).find(c => c.method === 'sendMessage' && c.body.chat_id === cust.tg)?.body.text || '';
  }
  return out;
}

// ------------------------------------------------------------------ scenarios
async function access() {
  console.log('\n-- access');
  const c = await customer();
  const is = async (label, promise, status) => {
    const r = await promise;
    check(`1  ${label}: ${status}`, r.status === status && typeof r.data?.error === 'string' && typeof r.data?.errorRu === 'string', `${r.status} ${JSON.stringify(r.data)}`);
  };
  await clearLimits();
  await is('no session', clear(null), 401);
  await is('admin', clear(T.admin), 403);
  await is('kitchen', clear(T.kitchen), 403);
  await is('courier', clear(T.courier), 403);

  await clearLimits();
  const codes = [];
  for (let i = 0; i < 10; i++) codes.push((await clear(c)).status);
  check('1  ten requests pass', codes.every(s => s === 200), codes);
  await is('11th request', clear(c), 429);
  const ipKey = (await sql("SELECT key FROM rate_limits WHERE key LIKE 'clear-history-ip:%'").first())?.key;
  await clearLimits();
  await sql('INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1000, ?)', ipKey, Date.now()).run();
  await is('IP flood limit', clear(c), 429);
  await clearLimits();
}

async function basics() {
  console.log('\n-- what is hidden');
  const c = await customer();
  const other = await customer();
  const finished = [await seed(c, 'completed'), await seed(c, 'cancelled')];
  const active = [];
  for (const s of ACTIVE) active.push(await seed(c, s));
  const foreign = [await seed(other, 'completed'), await seed(other, 'cancelled')];
  await sql("INSERT INTO order_ratings (order_id, user_id, phone, branch_id, food_stars, source, created_at, updated_at) VALUES (?, ?, ?, 'b-buv-markaz', 4, 'app', 1, 1)", finished[0], c.id, c.phone).run();

  const staffView = async () => {
    const paths = [
      ['admin orders', '/api/orders', T.admin],
      ['kitchen orders', '/api/orders', T.kitchen],
      ['admin customers', '/api/customers', T.admin],
      ['branch stats', '/api/restaurant/stats', T.kitchen],
      ['admin ratings', '/api/admin/ratings', T.admin],
    ];
    const out = {};
    for (const [name, path, token] of paths) {
      const r = await api(path, { token });
      if (r.status !== 200) throw new Error(`${name}: ${r.status}`);
      out[name] = r.data;
    }
    return out;
  };
  const before = await staffView();
  const etag = (await api('/api/orders', { token: c.token })).headers.get('etag');

  const r = await clear(c);
  check('2  hidden = 2', r.status === 200 && r.data.success === true && r.data.hidden === 2, r.data);
  check('2  all four active orders stay', same(await listIds(c), [...active].sort()), await listIds(c));
  const again = await clear(c);
  check('2  repeat gives 0', again.status === 200 && again.data.hidden === 0, again.data);
  check("3  another customer's orders are untouched", same(await listIds(other), [...foreign].sort()) && !(await isHidden(foreign[0])) && !(await isHidden(foreign[1])));
  const total = (await sql('SELECT COUNT(*) AS n FROM orders WHERE id IN (?, ?)', ...finished).first()).n;
  check('4  the rows still exist', total === 2, total);
  const after = await staffView();
  for (const name of Object.keys(before)) check(`4  ${name}: identical before and after`, same(before[name], after[name]), after[name]);
  check('4  the checked data is not empty', before['branch stats'] && before['admin ratings'] && before['admin orders'].some(o => o.id === finished[0]));

  const second = { ...c, token: await signIn(c.phone) };
  check('5  second login: still cleared', second.token !== c.token && same(await listIds(second), [...active].sort()));
  const tagged = await api('/api/orders', { token: second.token, headers: { 'If-None-Match': etag } });
  check('5  the old ETag gives 200', Boolean(etag) && tagged.status === 200, tagged.status);

  const byPhone = await seed(c, 'completed', { customerPhone: other.phone, userId: null });
  const byCustomerPhone = await seed(c, 'completed', { phone: other.phone, userId: null });
  const byUserId = await seed(c, 'completed', { phone: other.phone, customerPhone: other.phone });
  const legacy = await clear(c);
  check('3  rows matching by one phone column only are hidden', legacy.data.hidden === 2 && (await isHidden(byPhone)) && (await isHidden(byCustomerPhone)), legacy.data);
  check('3  a row with only the user_id is not', !(await isHidden(byUserId)));
}

async function statusChanges() {
  console.log('\n-- later status changes');
  await clearLimits();
  const c = await customer();
  const running = await seed(c, 'cooking');
  await clear(c);
  await patch(running, { status: 'completed' });
  check('6  active at clear, completed later: appears', await has(c, running));
  const fresh = await seed(c, 'received');
  check('6  a new order afterwards appears', await has(c, fresh));

  const hide = async status => {
    const id = await seed(c, status);
    await clearLimits();
    await clear(c);
    if (!(await isHidden(id))) throw new Error(`${id} was not hidden`);
    return id;
  };
  const shown = async id => !(await isHidden(id)) && (await has(c, id));

  const a = await hide('completed');
  await patch(a, { status: 'ready' });
  check('7  completed -> ready: visible', await shown(a));
  await patch(a, { status: 'completed' });
  check('7  completed again: visible', await shown(a));

  const b = await hide('cancelled');
  await patch(b, { status: 'received', reopen: true });
  check('7  cancelled -> reopened: visible', await shown(b));
  await patch(b, { status: 'completed' });
  check('7  reopened then completed: visible', await shown(b));

  const d = await hide('cancelled');
  await patch(d, { status: 'completed', reopen: true });
  check('7  cancelled -> completed: visible', await shown(d));

  const e = await hide('completed');
  await patch(e, { status: 'cancelled' });
  check('7  completed -> cancelled: visible', await shown(e));

  const f = await hide('completed');
  await patch(f, { note: 'QA izoh' });
  await patch(f, { status: 'completed', note: 'QA izoh 2' });
  check('8  admin note edit: still hidden', (await isHidden(f)) && !(await has(c, f)));
}

async function keepIds() {
  console.log('\n-- keepIds');
  await clearLimits();
  const c = await customer();
  const other = await customer();
  const kept = await seed(c, 'completed');
  const gone = await seed(c, 'completed');
  const theirs = await seed(other, 'completed');
  const r = await clear(c, [kept]);
  check('9  keepIds protects a completed order', r.data.hidden === 1 && same(await listIds(c), [kept]) && (await isHidden(gone)), r.data);

  for (const [label, junk] of [['a string', kept], ['numbers and bad ids', [1, null, {}, 'a b', 'x', "'); --"]]]) {
    await sql('UPDATE orders SET customer_hidden_at = NULL WHERE id = ?', kept).run();
    const j = await clear(c, junk);
    check(`9  junk keepIds (${label}): 200 and no protection`, j.status === 200 && j.data.hidden === 1 && (await isHidden(kept)), `${j.status} ${JSON.stringify(j.data)}`);
  }

  await sql('UPDATE orders SET customer_hidden_at = NULL WHERE id = ?', kept).run();
  const f = await clear(c, [theirs]);
  check('9  a foreign id has no effect', f.data.hidden === 1 && (await isHidden(kept)) && !(await isHidden(theirs)), f.data);
}

async function manyOrders() {
  console.log('\n-- more than 50');
  await clearLimits();
  const c = await customer();
  for (let i = 0; i < 55; i++) await seed(c, i % 2 ? 'completed' : 'cancelled');
  const before = (await listIds(c)).length;
  const r = await clear(c);
  check('10 all 55 are hidden and the list is empty', before === 50 && r.data.hidden === 55 && (await listIds(c)).length === 0, { before, ...r.data });
}

async function otherEndpoints() {
  console.log('\n-- ids, replay, rating');
  await clearLimits();
  const c = await customer();
  const other = await customer();
  const key = `ch-key-${Date.now()}`;
  const placed = await placeOrder(c, key);
  const id = placed.data?.orderId;
  if (!id) throw new Error(`order failed (${placed.status} ${placed.data?.error})`);
  await patch(id, { status: 'completed' });
  await clear(c);
  check('11 the order is hidden', !(await has(c, id)));
  const mine = await api(`/api/orders?ids=${id}`, { token: c.token });
  const theirs = await api(`/api/orders?ids=${id}`, { token: other.token });
  check('11 ?ids= still returns it to the owner', mine.data?.length === 1 && mine.data[0].id === id, mine.data);
  check('11 ?ids= gives another customer nothing', Array.isArray(theirs.data) && theirs.data.length === 0, theirs.data);

  const replay = await placeOrder(c, key);
  check('12 a replayed POST returns the same order', replay.status === 200 && replay.data.replayed === true && replay.data.orderId === id, `${replay.status} ${JSON.stringify(replay.data)}`);

  await webhook({ update_id: 10_000 + next(), callback_query: { id: `cb${next()}`, from: { id: c.tg }, data: `rf|${id}|5`, message: { message_id: 7, chat: { id: c.tg } } } });
  const stars = async () => (await sql('SELECT food_stars AS s FROM order_ratings WHERE order_id = ?', id).first())?.s;
  check('14 survey tap on a hidden order is saved', (await stars()) === 5, await stars());
  const rated = await api(`/api/orders/${id}/rating`, { method: 'POST', token: c.token, body: { comment: 'yaxshi' } });
  const comment = (await sql('SELECT comment FROM order_ratings WHERE order_id = ?', id).first())?.comment;
  check('14 POST /rating on a hidden order is saved', rated.status === 200 && comment === 'yaxshi', `${rated.status} ${JSON.stringify(rated.data)}`);
  check('14 the order stays hidden', (await isHidden(id)) && !(await has(c, id)));
}

async function bot() {
  console.log('\n-- bot');
  await clearLimits();
  const c = await customer();
  const older = await seed(c, 'cooking');
  const newer = await seed(c, 'completed');
  let got = await botStatus(c);
  check('13 before the clear: the newest order', Object.values(got).every(t => t.includes(`#${newer}`)), got);
  await clear(c);
  got = await botStatus(c);
  for (const [name, text] of Object.entries(got)) check(`13 ${name}: skips the hidden order`, text.includes(`#${older}`) && !text.includes(newer), text);
  await sql("UPDATE orders SET status = 'completed' WHERE id = ?", older).run();
  await clear(c);
  got = await botStatus(c);
  for (const [name, text] of Object.entries(got)) check(`13 ${name}: all hidden gives the "yo'q" text`, text.startsWith("Hozircha buyurtmangiz yo'q"), text);
}

async function promoAndCoins() {
  console.log('\n-- promo and coins');
  await clearLimits();
  const c = await customer();
  await sql(
    "INSERT INTO promo_codes (id, code, discount_type, discount_value, min_order_amount, max_uses, used_count, is_active, description_uz, created_at, once_per_user) VALUES ('pr-qa-once', 'QAONCE', 'fixed', 1000, 0, 100, 0, 1, 'QA', '2026-12-01', 1)",
  ).run();
  await sql('UPDATE users SET coins = 500 WHERE id = ?', c.id).run();
  const first = await placeOrder(c, `ch-promo-a-${Date.now()}`, { promoCode: 'QAONCE' });
  if (!first.data?.orderId) throw new Error(`order failed (${first.status} ${first.data?.error})`);
  await patch(first.data.orderId, { status: 'completed' });
  const r = await clear(c);
  const second = await placeOrder(c, `ch-promo-b-${Date.now()}`, { promoCode: 'QAONCE' });
  check('15 once-per-customer promo stays used', r.data.hidden === 1 && second.status === 409, `${second.status} ${JSON.stringify(second.data)}`);
  const coins = (await sql('SELECT coins FROM users WHERE id = ?', c.id).first()).coins;
  check('15 coins unchanged', coins === 500, coins);
}

async function workerColumnFirst() {
  console.log('\n-- 0010 after the worker');
  const main = w;
  const other = await startLocalWorker({ skipMigrations: ['0010'] });
  w = other;
  try {
    const col = await sql("SELECT type FROM pragma_table_info('orders') WHERE name = 'customer_hidden_at'").first();
    check('16 the worker creates the column', col?.type === 'INTEGER', col);
    const c = await customer();
    const id = await seed(c, 'completed');
    const r = await clear(c);
    check('16 the clear works', r.status === 200 && r.data.hidden === 1 && !(await has(c, id)), r.data);
    let error = '';
    await runSqlFile(w.db, 'migrations/0010_order_history_clear.sql').catch(e => (error = e.message));
    check('16 0010 afterwards fails with "duplicate column"', error.includes('duplicate column'), error);
    await sleep(100);
    check('17 second worker: nothing but the fake Telegram', other.tg.leaks.length === 0, other.tg.leaks);
  } finally {
    w = main;
    await other.dispose();
  }
}

// ------------------------------------------------------------------ run
async function main() {
  w = await startLocalWorker();
  try {
    T.admin = (await seedStaff(w)).admin;
    T.kitchen = await login(ACCOUNTS.restaurant);
    T.courier = await login(ACCOUNTS.courier);

    for (const scenario of [access, basics, statusChanges, keepIds, manyOrders, otherEndpoints, bot, promoAndCoins, workerColumnFirst]) {
      try {
        await scenario();
      } catch (e) {
        check(`${scenario.name} stopped with an error`, false, e.stack || e.message);
      }
    }
    await sleep(500);
    check('17 no request to any host except the fake Telegram', w.tg.leaks.length === 0 && w.tg.calls.length > 0, w.tg.leaks);
    check('17 no customer response contains customer_hidden_at', customerBodies.length > 20 && !customerBodies.some(t => t.includes('customer_hidden_at')), customerBodies.length);
  } finally {
    await w.dispose();
  }
  console.log(`\n${passed} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
}

main().catch(e => {
  console.error('Test error:', e);
  process.exit(1);
});
