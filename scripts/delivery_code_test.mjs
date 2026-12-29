// Delivery code, lateness alert, "not received" reports and courier-cancel alert, end to end against the real
// worker in miniflare (LOCAL ONLY).
//
//   node scripts/delivery_code_test.mjs        (npm run test:delivery)
//
// Needs nothing running: in-memory database, fake Telegram (see scripts/lib/local-worker.mjs).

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

const TEXT = {
  required: "Mijozdan 4 xonali yetkazish kodini so'rang. Kod maydoni ko'rinmasa, ilovani yopib qayta oching.",
  format: "Kod 4 ta raqamdan iborat bo'lishi kerak.",
  wrong: left => `Kod noto'g'ri. Yana ${left} ta urinish qoldi.`,
  locked: "Kod 5 marta noto'g'ri kiritildi. Endi buyurtmani faqat admin yakunlaydi. Adminga qo'ng'iroq qiling.",
  sent: "Bu buyurtmada kod yo'q edi. Kod hozir mijozga yuborildi. Mijozdan so'rab, qayta urinib ko'ring.",
  hint: 'Kodni yozish uchun buyurtmadagi "✅ Yetkazildi" tugmasini bosing va chiqqan xabarga javob qiling.',
  stored: "Xabaringiz administratorga yuborildi. Siz bilan bog'lanamiz.",
  already: 'Xabaringiz avval yuborilgan.',
  byCode: "Buyurtma siz aytgan kod bilan topshirilgan. Muammo bo'lsa, qo'ng'iroq qiling.",
  expired: "Xabar berish muddati (24 soat) o'tgan. Qo'ng'iroq qiling.",
};

// Telegram chats of the linked staff
const CHAT = { admin: 8_000_001, courier: 8_000_002, courier2: 8_000_003 };

let w;
const T = {}; // staff tokens
let seq = 0;
const next = () => ++seq;
const codes = new Set(); // every code that was ever valid

// ------------------------------------------------------------------ helpers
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
  let data = null;
  try { data = JSON.parse(text); } catch { /* empty */ }
  return { status: res.status, data, text };
}
const sql = (q, ...args) => w.db.prepare(q).bind(...args);
const orderRow = id => sql('SELECT * FROM orders WHERE id = ?', id).first();
const clearLimits = () => sql('DELETE FROM rate_limits').run();
const codeOf = async id => {
  const c = (await orderRow(id))?.delivery_code;
  if (c) codes.add(c);
  return c;
};
const otherThan = (code, n = 1) => String((Number(code) + n) % 10_000).padStart(4, '0');

async function login(cred) {
  const r = await api('/api/auth/staff-login', { method: 'POST', body: cred });
  if (!r.data?.token) throw new Error(`staff login failed (${r.status})`);
  return r.data.token;
}

async function customer() {
  const n = next();
  const phone = `+99890${String(1_000_000 + n)}`;
  const tg = 5_000_000 + n;
  const id = `u_dc${n}`;
  await sql('INSERT INTO users (id, phone, name, telegram_id, coins, token, created_at) VALUES (?, ?, ?, ?, 7, ?, ?)', id, phone, 'QA', tg, `dc_${n}`, Date.now()).run();
  await clearLimits();
  const sent = await api('/api/auth/send-otp', { method: 'POST', body: { phone } });
  const v = await api('/api/auth/verify-otp', { method: 'POST', body: { phone, code: sent.data.demoCode, name: 'QA' } });
  return { id, phone, tg, token: v.data.user.token };
}

async function order(cust, { pickup = false, key } = {}) {
  await clearLimits();
  const r = await api('/api/orders', {
    method: 'POST',
    token: cust.token,
    headers: { 'Idempotency-Key': key || `dc-key-${next()}-${Date.now()}` },
    body: { items: [{ product: { id: 'lavash-1' }, quantity: 1 }], deliveryType: pickup ? 'pickup' : 'delivery', address: "Test ko'cha 1", paymentMethod: 'cash', branchId: 'b-buv-markaz', customerName: 'QA' },
  });
  if (!r.data?.orderId) throw new Error(`order failed (${r.status} ${r.data?.error})`);
  return r.data.orderId;
}

const patch = (id, token, body) => api(`/api/orders/${id}`, { method: 'PATCH', token, body });
async function must(p) {
  const r = await p;
  if (r.status !== 200) throw new Error(`request failed (${r.status} ${r.data?.error})`);
  return r;
}
const to = (id, token, status, extra = {}) => must(patch(id, token, { status, ...extra }));
const complete = (id, token, deliveryCode) => patch(id, token, { status: 'completed', ...(deliveryCode !== undefined ? { deliveryCode } : {}) });

async function ready(cust, opts) {
  const id = await order(cust, opts);
  await to(id, T.kitchen, 'cooking');
  await to(id, T.kitchen, 'ready');
  return id;
}
/** An order the first courier is delivering. */
async function onTheWay(cust) {
  const id = await ready(cust);
  await to(id, T.courier, 'delivering');
  return id;
}

async function webhook(update, path) {
  const res = await w.fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': SECRETS.TELEGRAM_WEBHOOK_SECRET },
    body: JSON.stringify(update),
  });
  if (res.status !== 200) throw new Error(`webhook ${res.status}`);
}

async function since(fn) {
  const from = w.tg.calls.length;
  await fn();
  await sleep(150);
  const calls = w.tg.calls.slice(from);
  return {
    calls,
    answers: calls.filter(c => c.method === 'answerCallbackQuery').map(c => c.body),
    markups: calls.filter(c => c.method === 'editMessageReplyMarkup'),
    edits: calls.filter(c => c.method === 'editMessageText'),
    staff: calls.filter(c => c.method === 'sendMessage' && c.bot === 'staff').map(c => c.body),
    customer: calls.filter(c => c.method === 'sendMessage' && c.bot === 'customer').map(c => c.body),
  };
}

const staffTap = (chat, data) =>
  since(() => webhook({ update_id: 10_000 + next(), callback_query: { id: `s${next()}`, from: { id: chat }, data, message: { message_id: 9, chat: { id: chat } } } }, '/webhook/staff-bot'));
const staffSay = (chat, message) =>
  since(() => webhook({ update_id: 10_000 + next(), message: { message_id: next(), chat: { id: chat }, from: { id: chat, first_name: 'QA' }, ...message } }, '/webhook/staff-bot'));
const promptText = id =>
  `Yetkazish kodi: buyurtma #${id}\n\nMijozdan 4 xonali kodni so'rang va shu xabarga javob qilib yozing. Mijoz kodni bot xabarida yoki ilovadagi buyurtma sahifasida ko'radi.`;
const answerPrompt = (chat, id, text, isBot = true) => staffSay(chat, { text, reply_to_message: { message_id: 9, from: { id: 2, is_bot: isBot }, text: promptText(id) } });
const custTap = (cust, data, markup) =>
  since(() =>
    webhook(
      { update_id: 10_000 + next(), callback_query: { id: `c${next()}`, from: { id: cust.tg }, data, message: { message_id: 77, chat: { id: cust.tg }, ...(markup ? { reply_markup: markup } : {}) } } },
      '/webhook/telegram',
    ),
  );

const sent = (bot, chat, start) => w.tg.calls.filter(c => c.method === 'sendMessage' && c.bot === bot && c.body.chat_id === chat && c.body.text.startsWith(start));
const waitSent = async (bot, chat, start, n = 1) => {
  await w.tg.waitFor(() => sent(bot, chat, start).length >= n);
  await sleep(250);
  return sent(bot, chat, start).map(c => c.body);
};
const codeMessages = (cust, code) => w.tg.calls.filter(c => c.method === 'sendMessage' && c.bot === 'customer' && c.body.chat_id === cust.tg && c.body.text.includes(`Yetkazish kodi: <b>${code}</b>`));
const completedMessage = async (cust, id) => {
  const hit = await w.tg.waitFor(c => c.method === 'sendMessage' && c.bot === 'customer' && c.body.chat_id === cust.tg && c.body.text.includes(`(#${id}) `) && /yetkazildi!|topshirildi!/.test(c.body.text));
  return hit?.body;
};
const buttons = markup => (markup?.inline_keyboard || []).map(r => r.map(b => b.callback_data || (b.web_app ? 'track' : '?')));
const hasNr = (markup, id) => buttons(markup).some(r => r.includes(`nr|${id}`));

const myOrders = async cust => (await api('/api/orders', { token: cust.token })).data;
const mine = async (cust, id) => (await myOrders(cust)).find(o => o.id === id);
const listed = async (token, id) => (await api('/api/orders', { token })).data.find(o => o.id === id);
const report = (id, token) => api(`/api/orders/${id}/not-received`, { method: 'POST', token });

/** A fresh take must write a new code in the same step and tell the customer. */
async function takenProperly(label, cust, id, startedAt) {
  await w.tg.waitFor(() => w.tg.calls.some(c => c.bot === 'customer' && c.body.chat_id === cust.tg && c.body.text?.includes(`(#${id})`) && c.body.text.includes('Yetkazish kodi')));
  const o = await orderRow(id);
  check(`1  ${label}: 4 digit code, 0 tries, take time`, /^\d{4}$/.test(o.delivery_code || '') && o.delivery_code_tries === 0 && o.courier_taken_at >= startedAt && o.delivered_at === null, o);
  codes.add(o.delivery_code);
  const msg = w.tg.calls.filter(c => c.bot === 'customer' && c.body.chat_id === cust.tg && c.body.text?.includes(`(#${id})`) && c.body.text.includes(`<b>${o.delivery_code}</b>`)).at(-1);
  check(`1  ${label}: the customer gets the code and the warning`, Boolean(msg) && msg.body.text.includes("Kodni aytsangiz, buyurtmani olgan hisoblanasiz.") && msg.body.text.includes('Назвав код, вы подтверждаете получение.'), msg?.body.text);
}

// ------------------------------------------------------------------ scenarios
async function everyPath() {
  console.log('\n-- every path to "delivering"');
  const c = await customer();
  let at = Date.now();
  let id = await ready(c);
  await to(id, T.courier, 'delivering');
  await takenProperly('courier API', c, id, at);

  id = await ready(c);
  at = Date.now();
  await staffTap(CHAT.courier, `staff_status|${id}|delivering`);
  await takenProperly('courier bot', c, id, at);

  id = await ready(c);
  at = Date.now();
  await to(id, T.admin, 'delivering');
  await takenProperly('admin', c, id, at);

  id = await ready(c);
  await api('/api/courier/location', { method: 'POST', token: T.courier2, body: { lat: 40.58, lng: 71.04, status: 'available' } });
  at = Date.now();
  const dispatch = await api('/api/orders/auto-dispatch', { method: 'POST', token: T.admin });
  check('1  auto-dispatch assigned it', dispatch.data.assignments.some(a => a.orderId === id), dispatch.data);
  check('3  auto-dispatch answer has no code', !/delivery_?code/i.test(dispatch.text));
  await takenProperly('auto-dispatch', c, id, at);

  id = await ready(c);
  await to(id, T.admin, 'cancelled');
  at = Date.now();
  await to(id, T.admin, 'delivering', { reopen: true });
  await takenProperly('admin reopen from cancelled', c, id, at);

  await to(id, T.admin, 'completed');
  at = Date.now();
  await to(id, T.admin, 'delivering');
  await takenProperly('admin completed -> delivering', c, id, at);
  check('1  and the old confirmation is gone', (await orderRow(id)).delivery_confirmed_by === null);
}

async function ownerView() {
  console.log('\n-- owner view');
  const c = await customer();
  const id = await onTheWay(c);
  const code = await codeOf(id);
  check('2  owner sees the code in the full list', (await mine(c, id)).deliveryCode === code);
  check('2  and in ?ids=', (await api(`/api/orders?ids=${id}`, { token: c.token })).data[0].deliveryCode === code);
  await must(complete(id, T.courier, code));
  const after = await mine(c, id);
  check('2  afterwards the key stays and is null', 'deliveryCode' in after && after.deliveryCode === null, after);
  check('2  completed with the code: cannot report', after.canReportNotReceived === false && after.notReceivedAt === null, after);
}

async function leaks() {
  console.log('\n-- leaks');
  const c = await customer();
  const other = await customer();
  const key = `dc-replay-${Date.now()}`;
  const id = await ready(c, { key });
  await to(id, T.courier, 'delivering');
  const code = '7391';
  await sql('UPDATE orders SET delivery_code = ? WHERE id = ?', code, id).run();
  codes.add(code);
  const staffFrom = w.tg.calls.length;
  const clean = r => !/delivery_?code"/i.test(r.text) && !new RegExp(`\\b${code}\\b`).test(r.text);
  const views = {
    courier: await api('/api/orders', { token: T.courier }),
    'second courier': await api('/api/orders', { token: T.courier2 }),
    kitchen: await api('/api/orders', { token: T.kitchen }),
    admin: await api('/api/orders', { token: T.admin }),
    'anonymous ?ids=': await api(`/api/orders?ids=${id}`),
    'another customer': await api(`/api/orders?ids=${id}`, { token: other.token }),
    'replay (customer)': await api('/api/orders', { method: 'POST', token: c.token, headers: { 'Idempotency-Key': key }, body: { items: [] } }),
    'replay (staff, same phone and id)': await api('/api/orders', { method: 'POST', token: T.admin, body: { id, customerPhone: c.phone, items: [] } }),
    'PATCH note': await patch(id, T.admin, { note: 'qa' }),
    'PATCH repeat take': await patch(id, T.courier, { status: 'delivering' }),
    'error: no code': await complete(id, T.courier),
    'error: wrong': await complete(id, T.courier, otherThan(code)),
    'error: foreign courier': await complete(id, T.courier2, code),
    'error: customer': await patch(id, c.token, { status: 'completed', deliveryCode: code }),
    'devops export': await api('/api/admin/devops/export', { token: T.admin }),
    'SQL SELECT *': await api('/api/admin/devops/sql', { method: 'POST', token: T.admin, body: { query: 'SELECT * FROM orders' } }),
  };
  check('3  the courier list does contain the order', views.courier.text.includes(id) && views['replay (customer)'].data?.replayed === true && views['replay (staff, same phone and id)'].data?.replayed === true);
  for (const [label, r] of Object.entries(views)) check(`3  no code: ${label}`, clean(r), r.text.slice(0, 300));
  check('3  export and SQL still return orders', views['devops export'].data.orders.some(o => o.id === id) && views['SQL SELECT *'].data.results.some(o => o.id === id));
  for (const q of ['SELECT delivery_code AS x FROM orders', 'SELECT "delivery_code" FROM orders', "select substr(Delivery_Code,1,1) from orders"]) {
    const r = await api('/api/admin/devops/sql', { method: 'POST', token: T.admin, body: { query: q } });
    check(`3  SQL "${q}" is 403`, r.status === 403, r.status);
  }
  check('3  SQL delivery_code_tries stays allowed', (await api('/api/admin/devops/sql', { method: 'POST', token: T.admin, body: { query: 'SELECT delivery_code_tries FROM orders' } })).status === 200);
  await staffTap(CHAT.courier, `staff_status|${id}|completed`);
  await staffSay(CHAT.admin, { text: '/buyurtmalar' });
  await staffSay(CHAT.courier, { text: '/buyurtmalar' });
  await to(id, T.courier, 'cancelled', { cancelReason: 'qa' });
  await sleep(300);
  const staffText = JSON.stringify(w.tg.calls.slice(staffFrom).filter(x => x.bot === 'staff'));
  check('3  no staff bot message carries the code', staffText.length > 100 && !new RegExp(`\\b${code}\\b`).test(staffText));
  const logs = JSON.stringify((await sql('SELECT * FROM audit_logs').all()).results);
  check('3  audit_logs has no code', !new RegExp(`\\b${code}\\b`).test(logs) && !/delivery_?code/i.test(logs));
}

async function courierApi() {
  console.log('\n-- courier API');
  const c = await customer();
  const id = await onTheWay(c);
  const code = await codeOf(id);
  const is = async (label, promise, status, codeName, error) => {
    const r = await promise;
    check(`4  ${label}`, r.status === status && r.data?.code === codeName && r.data?.error === error, `${r.status} ${r.text}`);
    return r;
  };
  await is('no code: REQUIRED', complete(id, T.courier), 409, 'DELIVERY_CODE_REQUIRED', TEXT.required);
  await is('blank code: REQUIRED', complete(id, T.courier, '   '), 409, 'DELIVERY_CODE_REQUIRED', TEXT.required);
  await is('object instead of a code: REQUIRED', complete(id, T.courier, { toString: 1 }), 409, 'DELIVERY_CODE_REQUIRED', TEXT.required);
  await is('12a4: FORMAT', complete(id, T.courier, '12a4'), 400, 'DELIVERY_CODE_FORMAT', TEXT.format);
  await is('5 digits: FORMAT', complete(id, T.courier, `${code}1`), 400, 'DELIVERY_CODE_FORMAT', TEXT.format);
  check('4  none of them is counted', (await orderRow(id)).delivery_code_tries === 0);
  const wrong = await is('wrong code', complete(id, T.courier, otherThan(code)), 409, 'DELIVERY_CODE_WRONG', TEXT.wrong(4));
  check('4  attemptsLeft 4', wrong.data.attemptsLeft === 4);
  const ok = await complete(id, T.courier, ` ${code.slice(0, 2)} ${code.slice(2)} `);
  const o = await orderRow(id);
  check('4  correct code (with spaces): 200, confirmed by code', ok.status === 200 && o.status === 'completed' && o.delivery_confirmed_by === 'code' && o.delivery_code === null && o.delivery_code_tries === 0 && o.delivered_at > 0, o);
  const again = await complete(id, T.courier, code);
  check('4  repeat: alreadyApplied', again.status === 200 && again.data.alreadyApplied === true, again.text);

  const zero = await onTheWay(c);
  await sql("UPDATE orders SET delivery_code = '0042' WHERE id = ?", zero).run();
  check('4  42 is not 0042', (await complete(zero, T.courier, '42')).data.code === 'DELIVERY_CODE_FORMAT');
  check('4  leading zeros work', (await complete(zero, T.courier, '0042')).status === 200);
}

async function bruteForce() {
  console.log('\n-- parallel brute force');
  const c = await customer();
  const id = await onTheWay(c);
  const code = await codeOf(id);
  const rs = await Promise.all(Array.from({ length: 40 }, (_, i) => complete(id, T.courier, otherThan(code, i + 1))));
  const wrong = rs.filter(r => r.data?.code === 'DELIVERY_CODE_WRONG').map(r => r.data.attemptsLeft).sort();
  const locked = rs.filter(r => r.data?.code === 'DELIVERY_CODE_LOCKED');
  check('5  40 parallel guesses: 4 WRONG, the rest LOCKED', same(wrong, [1, 2, 3, 4]) && locked.length === 36 && locked.every(r => r.data.error === TEXT.locked), { wrong, locked: locked.length });
  const o = await orderRow(id);
  check('5  tries = 5, still delivering', o.delivery_code_tries === 5 && o.status === 'delivering', o);
  const alerts = await waitSent('staff', CHAT.admin, `🔒 <b>Yetkazish kodi 5 marta noto'g'ri kiritildi #${id}</b>`);
  check('5  exactly one admin alert', alerts.length === 1, alerts.length);
  const right = await complete(id, T.courier, code);
  check('5  then even the correct code is LOCKED', right.data?.code === 'DELIVERY_CODE_LOCKED' && (await orderRow(id)).status === 'delivering', right.text);
  const bot = await staffTap(CHAT.courier, `staff_status|${id}|completed`);
  check('5  the bot says locked and keeps the buttons', bot.answers.length === 1 && bot.answers[0].text === `⛔ ${TEXT.locked}` && bot.markups.length === 0 && bot.staff.length === 0, bot.answers);
  const reply = await answerPrompt(CHAT.courier, id, code);
  check('5  a reply to an old prompt is locked too', reply.staff.length === 1 && reply.staff[0].text === `⛔ ${TEXT.locked}` && (await orderRow(id)).status === 'delivering', reply.staff);
  check('5  admin list: codeLocked', (await listed(T.admin, id)).codeLocked === true);

  console.log('\n-- admin unlocks');
  const done = await patch(id, T.admin, { status: 'completed' });
  const after = await orderRow(id);
  check("6  admin completes a locked order: 'admin'", done.status === 200 && after.status === 'completed' && after.delivery_confirmed_by === 'admin', after);

  const two = await onTheWay(c);
  const twoCode = await codeOf(two);
  const both = await Promise.all([complete(two, T.courier, twoCode), complete(two, T.courier, twoCode)]);
  await completedMessage(c, two);
  await sleep(300);
  const msgs = w.tg.calls.filter(x => x.bot === 'customer' && x.method === 'sendMessage' && x.body.chat_id === c.tg && x.body.text.includes(`(#${two}) yetkazildi`));
  check('5  two parallel correct codes: both 200, one completion message', both.every(r => r.status === 200) && msgs.length === 1, { s: both.map(r => r.status), n: msgs.length });
}

async function newTake() {
  console.log('\n-- send back, take again, cancel');
  const c = await customer();
  const id = await onTheWay(c);
  await complete(id, T.courier, otherThan(await codeOf(id)));
  await to(id, T.admin, 'ready');
  let o = await orderRow(id);
  check('7  back to ready clears code, tries and take time', o.delivery_code === null && o.delivery_code_tries === 0 && o.courier_taken_at === null, o);
  const at = Date.now();
  const before = w.tg.calls.length;
  await to(id, T.courier, 'delivering');
  await w.tg.waitFor(x => w.tg.calls.indexOf(x) >= before && x.bot === 'customer' && x.body.text?.includes('Yetkazish kodi'));
  o = await orderRow(id);
  check('7  new take: code, 0 tries, message', /^\d{4}$/.test(o.delivery_code) && o.delivery_code_tries === 0 && o.courier_taken_at >= at && codeMessages(c, o.delivery_code).length >= 1, o);
  await to(id, T.courier, 'cancelled', { cancelReason: 'qa' });
  o = await orderRow(id);
  check('7  cancel clears the code', o.delivery_code === null && o.delivery_code_tries === 0, o);
}

async function legacy() {
  console.log('\n-- orders that have no code yet');
  const c = await customer();
  const id = await onTheWay(c);
  await sql('UPDATE orders SET delivery_code = NULL WHERE id = ?', id).run();
  const first = await complete(id, T.courier, '1234');
  const code = await codeOf(id);
  check('8  API: SENT, order not completed', first.status === 409 && first.data.code === 'DELIVERY_CODE_SENT' && first.data.error === TEXT.sent && (await orderRow(id)).status === 'delivering', first.text);
  await w.tg.waitFor(() => codeMessages(c, code).length > 0);
  check('8  a code was stored and sent to the customer', /^\d{4}$/.test(code || '') && codeMessages(c, code).length === 1, code);
  check('8  then the correct code works', (await complete(id, T.courier, code)).status === 200);

  const bot = await onTheWay(c);
  await sql("UPDATE orders SET delivery_code = '' WHERE id = ?", bot).run();
  const tap = await staffTap(CHAT.courier, `staff_status|${bot}|completed`);
  const botCode = await codeOf(bot);
  check('8  bot: alert, code message, prompt, buttons kept', tap.answers.length === 1 && tap.answers[0].text === `⛔ ${TEXT.sent}` && tap.answers[0].show_alert === true && tap.staff.some(m => m.text === promptText(bot)) && tap.customer.some(m => m.text.includes(`<b>${botCode}</b>`)) && tap.markups.length === 0, tap);
  await answerPrompt(CHAT.courier, bot, botCode);
  check('8  bot: then the correct code works', (await orderRow(bot)).status === 'completed');
}

async function staffBot() {
  console.log('\n-- staff bot');
  const c = await customer();
  const id = await onTheWay(c);
  const code = await codeOf(id);
  const tries = async () => (await orderRow(id)).delivery_code_tries;

  const tap = await staffTap(CHAT.courier, `staff_status|${id}|completed`);
  check('9  tap: one answer', tap.answers.length === 1 && tap.answers[0].text === "Mijozdan kodni so'rang", tap.answers);
  check('9  tap: prompt with ForceReply, buttons kept', tap.staff.length === 1 && tap.staff[0].text === promptText(id) && tap.staff[0].reply_markup.force_reply === true && tap.staff[0].reply_markup.input_field_placeholder === '4 xonali kod' && tap.markups.length === 0 && (await orderRow(id)).status === 'delivering', tap.staff);

  let r = await answerPrompt(CHAT.courier, id, otherThan(code));
  check('9  wrong reply: error and a new prompt', r.staff.length === 2 && r.staff[0].text === `⛔ ${TEXT.wrong(4)}` && r.staff[1].text === promptText(id), r.staff);
  r = await answerPrompt(CHAT.courier, id, 'abc');
  check('9  not digits: format error and a new prompt, not counted', r.staff.length === 2 && r.staff[0].text === `⛔ ${TEXT.format}` && (await tries()) === 1, r.staff);
  for (const text of ['/buyurtmalar', '📊 Statistika', '📦 Faol buyurtmalar']) {
    await answerPrompt(CHAT.courier, id, text);
    check(`9  reply "${text}" is not a try`, (await tries()) === 1);
  }
  r = await answerPrompt(CHAT.courier, id, code, false);
  check('9  reply to a non-bot message is ignored', (await orderRow(id)).status === 'delivering' && (await tries()) === 1 && r.staff[0]?.text === TEXT.hint, r.staff);
  r = await answerPrompt(CHAT.courier2, id, otherThan(code));
  check("9  another courier's reply: refused and not counted", r.staff.length === 1 && r.staff[0].text.startsWith('⛔ ') && (await tries()) === 1 && (await orderRow(id)).status === 'delivering', r.staff);
  r = await staffSay(CHAT.courier, { text: code });
  check('9  bare 4 digits: hint only', r.staff.length === 1 && r.staff[0].text === TEXT.hint && (await orderRow(id)).status === 'delivering' && (await tries()) === 1, r.staff);
  r = await answerPrompt(CHAT.courier, id, code);
  const o = await orderRow(id);
  check('9  correct reply completes', r.staff[0]?.text === `✅ #${id}: Yetkazildi` && o.status === 'completed' && o.delivery_confirmed_by === 'code', r.staff);
  check('9  and the customer is told', Boolean(await completedMessage(c, id)));
  r = await answerPrompt(CHAT.courier, id, code);
  check('9  replying again: already delivered', r.staff.length === 1 && r.staff[0].text === 'Bu buyurtma allaqachon yetkazilgan.', r.staff);
}

async function pickup() {
  console.log('\n-- pickup');
  const c = await customer();
  const id = await ready(c, { pickup: true });
  await to(id, T.kitchen, 'completed');
  const o = await orderRow(id);
  check('10 kitchen completes without a code, confirmation empty', o.status === 'completed' && o.delivery_confirmed_by === null && o.delivery_code === null, o);
  const msg = await completedMessage(c, id);
  check('10 no "not received" button', Boolean(msg) && !hasNr(msg.reply_markup, id), buttons(msg?.reply_markup));
  check('10 and the app says it cannot be reported', (await mine(c, id)).canReportNotReceived === false);
}

async function lateness() {
  console.log('\n-- lateness');
  await sql("UPDATE app_settings SET estimated_delivery_minutes = 30 WHERE id = 'global'").run();
  await sql("UPDATE orders SET status = 'cancelled' WHERE status = 'delivering'").run();
  const c = await customer();
  const id = await onTheWay(c);
  const age = minutes => sql('UPDATE orders SET courier_taken_at = ? WHERE id = ?', Date.now() - minutes * 60_000, id).run();
  const admin = () => sent('staff', CHAT.admin, `⏰ <b>Yetkazish kechikmoqda #${id}</b>`);
  const courier = (chat = CHAT.courier) => sent('staff', chat, `⏰ <b>Buyurtma #${id} kechikmoqda</b>`);
  await age(29);
  await w.runCron();
  check('11 at 29 minutes: nothing', admin().length === 0 && courier().length === 0);
  await age(31);
  await w.runCron();
  await w.runCron();
  check('11 at 31 minutes, cron twice: one alert, one reminder', admin().length === 1 && courier().length === 1, [admin().length, courier().length]);
  check('11 alert text', admin()[0]?.body.text.includes("Kuryer olganiga 31 daqiqa bo'ldi (me'yor: 30 daqiqa).") && admin()[0].body.text.includes('QA Kuryer'), admin()[0]?.body.text);
  check('11 reminder button', buttons(courier()[0]?.body.reply_markup)[0]?.[0] === `staff_status|${id}|completed`);
  const press = await staffTap(CHAT.courier, `staff_status|${id}|completed`);
  check('11 the reminder button asks for the code', press.staff.some(m => m.text === promptText(id)));

  await to(id, T.admin, 'ready');
  await to(id, T.courier, 'delivering');
  await age(31);
  await w.runCron();
  check('11 after a new take it can alert again', admin().length === 2 && courier().length === 2, [admin().length, courier().length]);

  const codeBefore = await codeOf(id);
  const at = Date.now();
  await to(id, T.admin, 'delivering', { courierId: 'qa-courier2' });
  let o = await orderRow(id);
  check('11 reassigning resets the time, keeps the code', o.courier_id === 'qa-courier2' && o.courier_taken_at >= at && o.late_alerted_at === null && o.delivery_code === codeBefore, o);
  await age(31);
  await w.runCron();
  check('11 the new courier is reminded', courier(CHAT.courier2).length === 1 && admin().length === 3, [courier(CHAT.courier2).length, admin().length]);
  await must(patch(id, T.admin, { courierId: 'qa-courier2' }));
  o = await orderRow(id);
  check('11 assigning the same courier again changes nothing', o.late_alerted_at !== null && o.courier_taken_at < at, o);
  await must(patch(id, T.admin, { courierId: 'qa-courier' }));
  o = await orderRow(id);
  check('11 reassigning without a status resets too', o.courier_taken_at >= at && o.late_alerted_at === null, o);
  check('11 admin list has the take time', (await listed(T.admin, id)).courierTakenAt === o.courier_taken_at);
  await to(id, T.admin, 'completed');
  await w.runCron();
  check('11 a finished order is never alerted', admin().length === 3);
}

async function notReceivedBot() {
  console.log('\n-- "not received", bot');
  const c = await customer();
  const stranger = await customer();
  // Taken by a courier, closed by the admin without the code
  const id = await onTheWay(c);
  await to(id, T.admin, 'completed');
  const msg = await completedMessage(c, id);
  check('12 admin-completed: stars, not received, tracking', same(buttons(msg?.reply_markup).slice(1), [[`nr|${id}`], ['track']]) && msg.reply_markup.inline_keyboard[1][0].text === '❌ Buyurtmani olmadim', buttons(msg?.reply_markup));
  let r = await custTap(c, `rf|${id}|4`);
  check('12 survives the food star', hasNr(r.edits[0]?.body.reply_markup, id), buttons(r.edits[0]?.body.reply_markup));
  r = await custTap(c, `rc|${id}|4`);
  check('12 survives the courier star', hasNr(r.edits[0]?.body.reply_markup, id), buttons(r.edits[0]?.body.reply_markup));
  const keyboard = r.edits[0].body.reply_markup;

  r = await custTap(stranger, `nr|${id}`, keyboard);
  check('12 foreign user refused, nothing stored', r.answers[0]?.text === 'Bu buyurtma sizga tegishli emas.' && r.markups.length === 0 && (await orderRow(id)).not_received_at === null, r.answers);

  const coins = async () => (await sql('SELECT coins FROM users WHERE id = ?', c.id).first()).coins;
  const before = await orderRow(id);
  const coinsBefore = await coins();
  r = await custTap(c, `nr|${id}`, keyboard);
  check('12 stored: one alert answer', r.answers.length === 1 && r.answers[0].text === TEXT.stored && r.answers[0].show_alert === true, r.answers);
  check('12 only the nr button is removed', r.markups.length === 1 && !hasNr(r.markups[0].body.reply_markup, id) && buttons(r.markups[0].body.reply_markup).length === buttons(keyboard).length - 1);
  const after = await orderRow(id);
  check('12 status, money and payout unchanged', after.not_received_at > 0 && after.status === before.status && after.total === before.total && after.courier_payout === before.courier_payout && (await coins()) === coinsBefore);
  const alerts = await waitSent('staff', CHAT.admin, `🚨 <b>Mijoz: buyurtmani olmadim! #${id}</b>`);
  check('12 one alert with courier, confirmation and count', alerts.length === 1 && alerts[0].text.includes('Topshirish: admin kodsiz yakunlagan') && alerts[0].text.includes('QA Kuryer') && alerts[0].text.includes('Bu mijozning 90 kun ichidagi xabarlari: 1 ta'), alerts[0]?.text);
  r = await custTap(c, `nr|${id}`, keyboard);
  check('12 second tap: already', r.answers[0]?.text === TEXT.already && r.markups.length === 1 && r.staff.length === 0, r.answers);
  const view = await mine(c, id);
  check('12 app: reported, no more button', view.notReceivedAt === after.not_received_at && view.canReportNotReceived === false, view);
  check('12 admin list shows the time', (await listed(T.admin, id)).notReceivedAt === after.not_received_at);

  const second = await ready(c);
  await to(second, T.admin, 'completed');
  await clearLimits();
  await must(report(second, c.token));
  const again = await waitSent('staff', CHAT.admin, `🚨 <b>Mijoz: buyurtmani olmadim! #${second}</b>`);
  check('12 second report of this customer: 2 ta', again[0]?.text.includes('xabarlari: 2 ta'), again[0]?.text);

  // Handed over with the code: no button, and an old or forged one does nothing
  const coded = await onTheWay(c);
  await must(complete(coded, T.courier, await codeOf(coded)));
  const codedMsg = await completedMessage(c, coded);
  check('12 code-completed: no nr row', Boolean(codedMsg) && !hasNr(codedMsg.reply_markup, coded), buttons(codedMsg?.reply_markup));
  r = await custTap(c, `rf|${coded}|5`);
  check('12 nor after rating', !hasNr(r.edits[0]?.body.reply_markup, coded));
  await clearLimits();
  r = await custTap(c, `nr|${coded}`, { inline_keyboard: [[{ text: 'x', callback_data: `nr|${coded}` }]] });
  check('12 forged button: refused and removed', r.answers[0]?.text === TEXT.byCode && r.markups.length === 1 && same(buttons(r.markups[0].body.reply_markup), []) && r.staff.length === 0, r.answers);
  const api409 = await report(coded, c.token);
  check('12 forged API call: 409 CONFIRMED_BY_CODE', api409.status === 409 && api409.data.code === 'CONFIRMED_BY_CODE' && api409.data.error === TEXT.byCode && Boolean(api409.data.errorRu), api409.text);
  await sleep(300);
  check('12 nothing stored, no alert', (await orderRow(coded)).not_received_at === null && sent('staff', CHAT.admin, `🚨 <b>Mijoz: buyurtmani olmadim! #${coded}</b>`).length === 0);

  const open = await onTheWay(c);
  r = await custTap(c, `nr|${open}`);
  check('12 not completed: refused, button stays', r.answers[0]?.text === 'Buyurtma hali yakunlanmagan.' && r.markups.length === 0, r.answers);
  await to(open, T.admin, 'cancelled');
  r = await custTap(c, `nr|${open}`);
  check('12 cancelled: says so', r.answers[0]?.text === 'Buyurtma bekor qilingan.', r.answers);
  r = await custTap(c, 'nr|JG-NOSUCHORDER');
  check('12 unknown order', r.answers[0]?.text === 'Buyurtma topilmadi.', r.answers);
  const old = await ready(c);
  await to(old, T.admin, 'completed');
  await sql('UPDATE orders SET delivered_at = ? WHERE id = ?', Date.now() - 25 * 3_600_000, old).run();
  r = await custTap(c, `nr|${old}`, { inline_keyboard: [[{ text: 'x', callback_data: `nr|${old}` }]] });
  check('12 older than 24 h: refused and removed', r.answers[0]?.text === TEXT.expired && r.markups.length === 1 && (await orderRow(old)).not_received_at === null, r.answers);
  await sql('INSERT OR REPLACE INTO rate_limits (key, count, window_start) VALUES (?, 10, ?)', `not-received:${c.id}`, Date.now()).run();
  r = await custTap(c, `nr|${old}`);
  check('12 rate limited', r.answers[0]?.text === "Juda ko'p so'rov. Birozdan keyin urinib ko'ring.", r.answers);
}

async function notReceivedApi() {
  console.log('\n-- "not received", API');
  const c = await customer();
  const stranger = await customer();
  const adminDone = async (opts) => {
    const id = await ready(c, opts);
    await to(id, T.admin, 'completed');
    return id;
  };
  const id = await adminDone();
  const is = async (label, promise, status, code) => {
    const r = await promise;
    check(`13 ${label}: ${status}${code ? ` ${code}` : ''}`, r.status === status && (!code || r.data?.code === code) && typeof r.data?.errorRu === 'string', `${r.status} ${r.text}`);
  };
  await clearLimits();
  check('13 owner may report', (await mine(c, id)).canReportNotReceived === true);
  await is('no session', report(id), 401);
  await is('staff session (admin)', report(id, T.admin), 403);
  await is('staff session (courier)', report(id, T.courier), 403);
  await is('foreign customer', report(id, stranger.token), 403);
  await is('unknown order', report('JG-NOSUCHORDER', c.token), 404);
  const pick = await adminDone({ pickup: true });
  await clearLimits();
  await is('pickup', report(pick, c.token), 400);
  const open = await order(c);
  await is('not completed', report(open, c.token), 409, 'NOT_COMPLETED');
  const old = await adminDone();
  await sql('UPDATE orders SET delivered_at = ? WHERE id = ?', Date.now() - 25 * 3_600_000, old).run();
  await clearLimits();
  check('13 25 h old: the app hides the button', (await mine(c, old)).canReportNotReceived === false);
  await is('25 h old', report(old, c.token), 409, 'NOT_RECEIVED_EXPIRED');
  const never = await adminDone();
  await sql('UPDATE orders SET delivered_at = NULL WHERE id = ?', never).run();
  await is('order completed before this feature', report(never, c.token), 409, 'NOT_RECEIVED_EXPIRED');
  await sql('INSERT OR REPLACE INTO rate_limits (key, count, window_start) VALUES (?, 10, ?)', `not-received:${c.id}`, Date.now()).run();
  await is('rate limit', report(id, c.token), 429);
  await clearLimits();
  check('13 refusals stored nothing', (await orderRow(id)).not_received_at === null);

  const rs = await Promise.all([1, 2, 3, 4, 5].map(() => report(id, c.token)));
  check('13 parallel reports: all 200, one is new', rs.every(r => r.status === 200 && r.data.success) && rs.filter(r => !r.data.alreadyReported).length === 1, rs.map(r => r.text));
  const alerts = await waitSent('staff', CHAT.admin, `🚨 <b>Mijoz: buyurtmani olmadim! #${id}</b>`);
  check('13 one alert', alerts.length === 1, alerts.length);
  check('13 status unchanged', (await orderRow(id)).status === 'completed');
}

async function courierCancel() {
  console.log('\n-- courier cancels a taken order');
  const c = await customer();
  const alerts = id => sent('staff', CHAT.admin, `⚠️ <b>Kuryer olgan buyurtmasini bekor qildi #${id}</b>`);
  const id = await onTheWay(c);
  await to(id, T.courier, 'cancelled', { cancelReason: 'Moped <buzildi>' });
  await to(id, T.courier, 'cancelled', { cancelReason: 'again' });
  await w.tg.waitFor(() => alerts(id).length > 0);
  await sleep(300);
  check('14 one alert with the escaped reason', alerts(id).length === 1 && alerts(id)[0].body.text.includes('Sabab: Moped &lt;buzildi&gt;'), alerts(id).map(a => a.body.text));
  const bot = await onTheWay(c);
  await staffTap(CHAT.courier, `staff_status|${bot}|cancelled`);
  check('14 cancel in the bot alerts too', alerts(bot).length === 1, alerts(bot).length);
  const byAdmin = await onTheWay(c);
  await to(byAdmin, T.admin, 'cancelled');
  const byKitchen = await ready(c);
  await to(byKitchen, T.kitchen, 'cancelled');
  await sleep(400);
  check('14 admin or kitchen cancel: no such alert', alerts(byAdmin).length === 0 && alerts(byKitchen).length === 0);
}

async function columnsByWorker() {
  console.log('\n-- 0011 after the worker');
  const other = await startLocalWorker({ skipMigrations: ['0011'] });
  const names = ['delivery_code', 'delivery_code_tries', 'courier_taken_at', 'late_alerted_at', 'delivery_confirmed_by', 'delivered_at', 'not_received_at'];
  const columns = async db =>
    (await db.prepare("SELECT name, type, dflt_value as d FROM pragma_table_info('orders')").all()).results.filter(x => names.includes(x.name)).sort((a, b) => a.name.localeCompare(b.name));
  const made = await columns(other.db);
  check('15 the worker creates all 7 columns, same as the migration', made.length === 7 && same(made, await columns(w.db)), made);
  let error = '';
  await runSqlFile(other.db, 'migrations/0011_delivery_code.sql').catch(e => (error = e.message));
  check('15 the migration must then be skipped (duplicate column)', /duplicate column/i.test(error), error);
  await other.dispose();
}

async function loginCodes() {
  console.log('\n-- login code (OTP) under parallel requests');
  const phone = '+998917000001';
  const failKey = `otp-fail:${phone}`;
  const fails = async () => (await sql('SELECT count FROM rate_limits WHERE key = ?', failKey).first())?.count ?? 0;
  const otpRow = () => sql('SELECT * FROM otp_codes WHERE phone = ?', phone).first();
  const sessions = async () => (await sql("SELECT COUNT(*) AS n FROM auth_sessions").first()).n;
  const newCode = async () => (await api('/api/auth/send-otp', { method: 'POST', body: { phone } })).data.demoCode;
  const verify = code => api('/api/auth/verify-otp', { method: 'POST', body: { phone, code, name: 'QA' } });
  const wrongOf = code => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

  await clearLimits();
  let code = await newCode();
  let before = await sessions();
  let rs = await Promise.all(Array.from({ length: 40 }, () => verify(wrongOf(code))));
  check('17 40 parallel wrong codes: 5 guesses, the rest refused', rs.filter(r => r.status === 400).length === 5 && rs.filter(r => r.status === 429).length === 35, rs.map(r => r.status));
  check('17 attempts = 5, 5 daily fails, no session', (await otpRow()).attempts === 5 && (await fails()) === 5 && (await sessions()) === before, [await otpRow(), await fails()]);
  check('17 the right code is then refused too', (await verify(code)).status === 429 && (await sessions()) === before);

  // The daily limit holds against a burst: 8 fails so far, 2 guesses left
  await sql('UPDATE rate_limits SET count = 8 WHERE key = ?', failKey).run();
  await sql("DELETE FROM rate_limits WHERE key LIKE 'otp-phone:%'").run();
  code = await newCode();
  rs = await Promise.all(Array.from({ length: 10 }, () => verify(wrongOf(code))));
  check('17 a burst cannot pass the daily limit', rs.filter(r => r.status === 400).length <= 2 && (await sessions()) === before, rs.map(r => r.status));

  await clearLimits();
  code = await newCode();
  before = await sessions();
  rs = await Promise.all(Array.from({ length: 40 }, () => verify(code)));
  check('17 parallel correct codes: exactly one login', rs.filter(r => r.status === 200).length === 1 && (await sessions()) === before + 1, rs.map(r => r.status));
  check('17 a correct login uses no daily fails', (await fails()) === 0, await fails());
  // One slot left for the day: a repeated correct request must neither block the login nor keep the slot
  for (let i = 0; i < 5; i++) {
    await clearLimits();
    code = await newCode();
    await sql('INSERT OR REPLACE INTO rate_limits (key, count, window_start) VALUES (?, 9, ?)', failKey, Date.now()).run();
    rs = await Promise.all([verify(code), verify(code)]);
    check(`17 last daily slot, two correct requests: one login, count stays 9 (${i + 1})`, rs.filter(r => r.status === 200).length === 1 && (await fails()) === 9, [rs.map(r => r.status), await fails()]);
  }
  await clearLimits();
  code = await newCode();
  await verify(wrongOf(code));
  check('17 the 2nd try with the right code works and keeps only the real fail', (await verify(code)).status === 200 && (await fails()) === 1, await fails());
  check('17 the login message warns about the courier', await (async () => {
    const c = await customer();
    await clearLimits();
    await api('/api/auth/send-otp', { method: 'POST', body: { phone: c.phone } });
    return sent('customer', c.tg, '🔐 <b>JanGO Tezkor tasdiqlash kodi</b>').at(-1)?.body.text.includes('Kuryerga ham aytmang: unga faqat 4 xonali yetkazish kodi aytiladi.');
  })());
}

async function abuse() {
  console.log('\n-- abuse');
  const c = await customer();

  // API and bot guesses at the same moment
  let id = await onTheWay(c);
  let code = await codeOf(id);
  await Promise.all([
    ...Array.from({ length: 12 }, (_, i) => complete(id, T.courier, otherThan(code, i + 1))),
    ...Array.from({ length: 12 }, (_, i) => answerPrompt(CHAT.courier, id, otherThan(code, i + 20))),
  ]);
  await sleep(300);
  let o = await orderRow(id);
  check('18 mixed API + bot burst: 5 tries, still delivering', o.delivery_code_tries === 5 && o.status === 'delivering', o);
  check('18 and one alert', sent('staff', CHAT.admin, `🔒 <b>Yetkazish kodi 5 marta noto'g'ri kiritildi #${id}</b>`).length === 1);

  await to(id, T.admin, 'ready');
  await to(id, T.courier, 'delivering');
  o = await orderRow(id);
  check('18 after a lock: admin -> ready -> take gives 0 tries', o.delivery_code_tries === 0, o);
  check('18 and the courier completes', (await complete(id, T.courier, await codeOf(id))).status === 200);

  // A replayed webhook update counts once
  id = await onTheWay(c);
  code = await codeOf(id);
  const update = {
    update_id: 10_000 + next(),
    message: { message_id: next(), chat: { id: CHAT.courier }, from: { id: CHAT.courier }, text: otherThan(code), reply_to_message: { message_id: 9, from: { id: 2, is_bot: true }, text: promptText(id) } },
  };
  await webhook(update, '/webhook/staff-bot');
  await webhook(update, '/webhook/staff-bot');
  check('18 replayed update_id: one try', (await orderRow(id)).delivery_code_tries === 1);

  // Deactivated courier
  const gone = { login: 'qa_courier3', pass: 'Local-Courier3-2026x' };
  await must(api('/api/staff', { method: 'POST', token: T.admin, body: { id: 'qa-courier3', role: 'courier', ...gone, name: 'QA Kuryer 3', phone: '+998900000014' } }));
  const goneToken = await login(gone);
  const goneChat = 8_000_004;
  await sql("INSERT INTO staff_bot_links (chat_id, staff_id, role, branch_id, linked_at) VALUES (?, 'qa-courier3', 'courier', NULL, ?)", goneChat, Date.now()).run();
  id = await ready(c);
  await to(id, goneToken, 'delivering');
  code = await codeOf(id);
  await must(api('/api/staff/qa-courier3', { method: 'PUT', token: T.admin, body: { name: 'QA Kuryer 3', role: 'courier', phone: '+998900000014', isActive: false } }));
  const oldButton = await staffTap(goneChat, `staff_status|${id}|completed`);
  check('18 deactivated courier: old button refused', oldButton.answers[0]?.text === "Ruxsat yo'q" && !oldButton.staff.some(m => m.text === promptText(id)), oldButton.answers);
  await answerPrompt(goneChat, id, code);
  const oldToken = await complete(id, goneToken, code);
  o = await orderRow(id);
  check('18 old prompt reply and old token refused, nothing counted', oldToken.status >= 401 && o.status === 'delivering' && o.delivery_code_tries === 0, [oldToken.status, o.status, o.delivery_code_tries]);

  // A courier who is also a customer cannot report someone else's order
  const rider = await customer();
  await sql("UPDATE users SET telegram_id = ? WHERE id = ?", CHAT.courier, rider.id).run();
  id = await onTheWay(c);
  await to(id, T.admin, 'completed');
  const press = await custTap({ tg: CHAT.courier }, `nr|${id}`);
  check("18 courier-as-customer: someone else's order refused", press.answers[0]?.text === 'Bu buyurtma sizga tegishli emas.' && (await orderRow(id)).not_received_at === null, press.answers);
  await sql('UPDATE users SET telegram_id = NULL WHERE id = ?', rider.id).run();

  // Parallel "not received" from the bot and the app
  await clearLimits();
  await Promise.all([...Array.from({ length: 5 }, () => custTap(c, `nr|${id}`)), report(id, c.token)]);
  await sleep(300);
  check('18 parallel nr taps + API: stored once, one alert', (await orderRow(id)).not_received_at > 0 && sent('staff', CHAT.admin, `🚨 <b>Mijoz: buyurtmani olmadim! #${id}</b>`).length === 1);

  // Two cron runs at once
  id = await onTheWay(c);
  await sql('UPDATE orders SET courier_taken_at = ? WHERE id = ?', Date.now() - 31 * 60_000, id).run();
  await Promise.all([w.runCron(), w.runCron()]);
  await sleep(300);
  check('18 parallel cron runs alert once', sent('staff', CHAT.admin, `⏰ <b>Yetkazish kechikmoqda #${id}</b>`).length === 1 && sent('staff', CHAT.courier, `⏰ <b>Buyurtma #${id} kechikmoqda</b>`).length === 1);
}

async function sharedChats() {
  console.log('\n-- group chats');
  const c = await customer();
  const id = await ready(c);
  const group = -100_500;
  const chat = { id: group, type: 'supergroup' };
  const staffUpdate = update => since(() => webhook({ update_id: 10_000 + next(), ...update }, '/webhook/staff-bot'));
  const custUpdate = update => since(() => webhook({ update_id: 10_000 + next(), ...update }, '/webhook/telegram'));
  const links = async () => (await sql('SELECT COUNT(*) AS n FROM staff_bot_links').first()).n;

  const linkedBefore = await links();
  let r = await staffUpdate({ message: { message_id: next(), chat, from: { id: 42 }, contact: { user_id: 42, phone_number: '+998900000012' } } });
  check('19 staff bot: no link from a group', r.calls.length === 0 && (await links()) === linkedBefore, r.calls);
  // Even a group that was linked before this rule can't act
  await sql("INSERT INTO staff_bot_links (chat_id, staff_id, role, branch_id, linked_at) VALUES (?, 'qa-courier', 'courier', NULL, ?)", group, Date.now()).run();
  r = await staffUpdate({ callback_query: { id: `g${next()}`, from: { id: group }, data: `staff_status|${id}|delivering`, message: { message_id: 9, chat } } });
  check('19 staff bot: group button only answered', r.calls.length === 1 && r.answers[0]?.text === 'Bot faqat shaxsiy chatda ishlaydi.' && (await orderRow(id)).status === 'ready', r.calls);
  r = await staffUpdate({ message: { message_id: next(), chat, from: { id: 42 }, text: '/buyurtmalar' } });
  check('19 staff bot: group message ignored', r.calls.length === 0, r.calls);
  r = await staffUpdate({ callback_query: { id: `g${next()}`, from: { id: 42 }, data: `staff_status|${id}|delivering`, message: { message_id: 9, chat: { id: CHAT.courier, type: 'private' } } } });
  check("19 staff bot: another person's press is refused", r.calls.length === 1 && (await orderRow(id)).status === 'ready', r.calls);
  await sql('DELETE FROM staff_bot_links WHERE chat_id = ?', group).run();
  r = await staffUpdate({ callback_query: { id: `g${next()}`, from: { id: CHAT.courier }, data: `staff_status|${id}|delivering`, message: { message_id: 9, chat: { id: CHAT.courier, type: 'private' } } } });
  check('19 the same button works in the private chat', (await orderRow(id)).status === 'delivering');

  const phone = '+998917000002';
  r = await custUpdate({ message: { message_id: next(), chat, from: { id: 43 }, contact: { user_id: 43, phone_number: phone } } });
  check('19 customer bot: no link from a group', r.calls.length === 0 && !(await sql('SELECT 1 AS x FROM users WHERE phone = ?', phone).first()), r.calls);
  r = await custUpdate({ message: { message_id: next(), chat, from: { id: c.tg }, text: '/status' } });
  check('19 customer bot: /status in a group sends nothing', r.calls.length === 0, r.calls);
  r = await custUpdate({ callback_query: { id: `g${next()}`, from: { id: c.tg }, data: 'cb_status', message: { message_id: 9, chat } } });
  check('19 customer bot: group button only answered, no code', r.calls.length === 1 && r.answers[0]?.text === 'Bot faqat shaxsiy chatda ishlaydi.', r.calls);

  console.log('\n-- /status');
  const code = await codeOf(id);
  const status = () => custUpdate({ message: { message_id: next(), chat: { id: c.tg, type: 'private' }, from: { id: c.tg }, text: '/status' } });
  r = await status();
  check('20 /status while delivering shows the code', r.customer.length === 1 && r.customer[0].text.includes(`Yetkazish kodi: <b>${code}</b>`) && r.customer[0].text.includes("Agar bir nechta kod kelgan bo'lsa, eng oxirgisi amal qiladi.") && r.customer[0].text.includes('Если кодов несколько, действует последний.'), r.customer);
  await must(complete(id, T.courier, code));
  await completedMessage(c, id); // sent in the background: it must not land in the next capture
  r = await status();
  check('20 /status afterwards: no code', r.customer.length === 1 && !r.customer[0].text.includes('Yetkazish kodi') && !r.customer[0].text.includes('Код доставки'), r.customer);
}

// ------------------------------------------------------------------ run
async function main() {
  w = await startLocalWorker();
  try {
    T.admin = (await seedStaff(w)).admin;
    T.kitchen = await login(ACCOUNTS.restaurant);
    T.courier = await login(ACCOUNTS.courier);
    const second = { login: 'qa_courier2', pass: 'Local-Courier2-2026x' };
    await must(api('/api/staff', { method: 'POST', token: T.admin, body: { id: 'qa-courier2', role: 'courier', ...second, name: 'QA Kuryer 2', phone: '+998900000013' } }));
    T.courier2 = await login(second);
    const adminId = (await sql("SELECT id FROM staff_accounts WHERE role = 'admin' LIMIT 1").first()).id;
    for (const [chat, staffId, role] of [[CHAT.admin, adminId, 'admin'], [CHAT.courier, 'qa-courier', 'courier'], [CHAT.courier2, 'qa-courier2', 'courier']]) {
      await sql('INSERT INTO staff_bot_links (chat_id, staff_id, role, branch_id, linked_at) VALUES (?, ?, ?, NULL, ?)', chat, staffId, role, Date.now()).run();
    }

    for (const scenario of [everyPath, ownerView, leaks, courierApi, bruteForce, newTake, legacy, staffBot, pickup, lateness, notReceivedBot, notReceivedApi, courierCancel, loginCodes, abuse, sharedChats, columnsByWorker]) {
      try {
        await scenario();
      } catch (e) {
        check(`${scenario.name} stopped with an error`, false, e.stack || e.message);
      }
    }
    await sleep(500);
    const staffTexts = w.tg.calls.filter(x => x.bot === 'staff').map(x => x.body.text || '');
    const leaked = [...codes].filter(code => staffTexts.some(t => new RegExp(`(Kod|kod)[^\\n]*\\b${code}\\b`).test(t)));
    check('3  no staff message ever named a code', codes.size > 10 && leaked.length === 0, leaked);
    check('16 no request to any host except the fake Telegram', w.tg.leaks.length === 0 && w.tg.calls.length > 50, w.tg.leaks);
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
