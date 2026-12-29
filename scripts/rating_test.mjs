// Ratings and combo sets, end to end against the real worker in miniflare (LOCAL ONLY).
//
//   node scripts/rating_test.mjs        (npm run test:rating)
//
// Needs nothing running: in-memory database, fake Telegram (see scripts/lib/local-worker.mjs).

import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { ACCOUNTS, SECRETS, runSqlFile, seedStaff, startLocalWorker } from './lib/local-worker.mjs';

let passed = 0;
let failures = 0;
function check(name, ok, detail = '') {
  if (ok) passed++;
  else failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail !== '' ? `  (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : ''}`);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const SURVEY = '\n\n⭐ <b>Taom sizga yoqdimi? Baholang:</b>';
const COURIER_Q = '\n🛵 <b>Kuryer xizmatini baholang:</b>';
const THANKS = '\n\n🙏 <b>Bahoyingiz uchun rahmat!</b>';
const completedText = (id, pickup = false) =>
  `✅ <b>Buyurtmangiz (#${id}) ${pickup ? 'topshirildi' : 'yetkazildi'}!</b>\n\nYoqimli ishtaha! JanGO'ni tanlaganingiz uchun rahmat! 😋`;
const promptText = id => `Izoh: buyurtma #${id}\n\nFikringizni shu xabarga javob qilib yozing (500 belgigacha).`;

let w;
const T = {}; // staff tokens
let seq = 0;
const next = () => ++seq;

// ------------------------------------------------------------------ helpers
const bodies = []; // every API response body, for the "no ratingJson anywhere" check
async function api(path, { method = 'GET', token, body, headers = {} } = {}) {
  const res = await w.fetch(path, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  bodies.push(text);
  let data = null;
  try { data = JSON.parse(text); } catch { /* empty */ }
  return { status: res.status, data, headers: res.headers };
}
const sql = (q, ...args) => w.db.prepare(q).bind(...args);
const codeOf = async id => (await sql('SELECT delivery_code AS c FROM orders WHERE id = ?', id).first())?.c;
/** A courier completes with the code the customer would tell him. */
const handOver = async (id, token) => patch(id, token, 'completed', { deliveryCode: await codeOf(id) });
const row = id => sql('SELECT * FROM order_ratings WHERE order_id = ?', id).first();
const survey = id => sql('SELECT * FROM rating_surveys WHERE order_id = ?', id).first();
const clearLimits = () => sql('DELETE FROM rate_limits').run();

async function login(cred) {
  const r = await api('/api/auth/staff-login', { method: 'POST', body: cred });
  if (!r.data?.token) throw new Error(`staff login failed (${r.status})`);
  return r.data.token;
}

/** A customer with an account and a session; `linked: false` = no Telegram. */
async function customer({ linked = true } = {}) {
  const n = next();
  const phone = `+99890${String(1_000_000 + n)}`;
  const tg = linked ? 5_000_000 + n : null;
  const id = `u_qa${n}`;
  await sql('INSERT INTO users (id, phone, name, telegram_id, coins, token, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)', id, phone, 'QA', tg, `qa_${n}`, Date.now()).run();
  await clearLimits();
  const sent = await api('/api/auth/send-otp', { method: 'POST', body: { phone } });
  const v = await api('/api/auth/verify-otp', { method: 'POST', body: { phone, code: sent.data.demoCode, name: 'QA' } });
  return { id, phone, tg, token: v.data.user.token };
}

async function order(cust, { pickup = false, productId = 'lavash-1', key } = {}) {
  await clearLimits();
  const clientKey = key || `rt-key-${next()}-${Date.now()}`;
  const r = await api('/api/orders', {
    method: 'POST',
    token: cust.token,
    headers: { 'Idempotency-Key': clientKey },
    body: { items: [{ product: { id: productId }, quantity: 1 }], deliveryType: pickup ? 'pickup' : 'delivery', address: "Test ko'cha 1", paymentMethod: 'cash', branchId: 'b-buv-markaz', customerName: 'QA' },
  });
  if (!r.data?.orderId) throw new Error(`order failed (${r.status} ${r.data?.error})`);
  return r.data.orderId;
}

const patch = (id, token, status, extra = {}) => api(`/api/orders/${id}`, { method: 'PATCH', token, body: { status, ...extra } });
async function must(p) {
  const r = await p;
  if (r.status !== 200) throw new Error(`status change failed (${r.status} ${r.data?.error})`);
  return r;
}

const customerMessages = chat => w.tg.calls.filter(c => c.method === 'sendMessage' && c.bot === 'customer' && c.body.chat_id === chat);
const isCompleted = (c, chat, id) =>
  c.method === 'sendMessage' && c.bot === 'customer' && c.body.chat_id === chat && c.body.text.startsWith(completedText(id).slice(0, 20)) && c.body.text.includes(`(#${id}) `) && /yetkazildi!|topshirildi!/.test(c.body.text);
const completedMessages = (chat, id) => w.tg.calls.filter(c => isCompleted(c, chat, id));
const waitCompleted = (chat, id) => w.tg.waitFor(c => isCompleted(c, chat, id));
const buttons = markup => (markup?.inline_keyboard || []).map(r => r.map(b => b.callback_data || (b.web_app ? 'track' : '?')));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const stars = (kind, id) => [1, 2, 3, 4, 5].map(n => `${kind}|${id}|${n}`);

/** Cooked, ready, then delivered by a courier (`courier: null` = the admin closes it without one). */
async function deliver(cust, id, { courier = T.courier, pickup = false } = {}) {
  await must(patch(id, T.kitchen, 'cooking'));
  await must(patch(id, T.kitchen, 'ready'));
  if (pickup) await must(patch(id, T.kitchen, 'completed'));
  else if (courier) {
    await must(patch(id, courier, 'delivering'));
    await must(handOver(id, courier));
  } else await must(patch(id, T.admin, 'completed'));
  if (cust.tg && !(await waitCompleted(cust.tg, id))) throw new Error(`no "completed" message for ${id}`);
}
async function done(cust, opts = {}) {
  const id = await order(cust, opts);
  await deliver(cust, id, opts);
  return id;
}

async function webhook(update, path = '/webhook/telegram') {
  const res = await w.fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': SECRETS.TELEGRAM_WEBHOOK_SECRET },
    body: JSON.stringify(update),
  });
  if (res.status !== 200) throw new Error(`webhook ${res.status}`);
}

const answerCounts = []; // one entry per pressed button
/** Presses an inline button and returns what the bot did. */
async function tap(cust, data, { updateId = 10_000 + next(), noMessage = false } = {}) {
  const from = w.tg.calls.length;
  await webhook({
    update_id: updateId,
    callback_query: { id: `cb${next()}`, from: { id: cust.tg }, data, ...(noMessage ? {} : { message: { message_id: 77, chat: { id: cust.tg } } }) },
  });
  const calls = w.tg.calls.slice(from);
  const answers = calls.filter(c => c.method === 'answerCallbackQuery');
  return {
    calls,
    answers,
    answer: answers[0]?.body.text,
    alert: Boolean(answers[0]?.body.show_alert),
    edits: calls.filter(c => c.method === 'editMessageText'),
    markups: calls.filter(c => c.method === 'editMessageReplyMarkup'),
    sends: calls.filter(c => c.method === 'sendMessage'),
  };
}
async function press(cust, data, opts) {
  const r = await tap(cust, data, opts);
  answerCounts.push({ data, n: r.answers.length });
  return r;
}

/** Sends a chat message and returns what the bot sent back. */
async function say(cust, message) {
  const from = w.tg.calls.length;
  await webhook({ update_id: 10_000 + next(), message: { message_id: next(), chat: { id: cust.tg }, from: { id: cust.tg, first_name: 'QA' }, ...message } });
  return w.tg.calls.slice(from).filter(c => c.method === 'sendMessage');
}
const replyTo = (id, extra = {}, isBot = true) => ({ reply_to_message: { message_id: 5, from: { id: 1, is_bot: isBot }, text: promptText(id) }, ...extra });

const rate = (cust, id, body) => api(`/api/orders/${id}/rating`, { method: 'POST', token: cust?.token ?? cust, body });
const myOrders = async cust => (await api('/api/orders', { token: cust.token })).data;

// ------------------------------------------------------------------ scenarios
async function surveys() {
  console.log('\n-- survey');
  const c = await customer();
  const id = await done(c);
  await sleep(300);
  let msgs = completedMessages(c.tg, id);
  check('1  API completion: one message', msgs.length === 1, msgs.length);
  check('1  text is the completed text + the question', msgs[0]?.body.text === completedText(id) + SURVEY, msgs[0]?.body.text);
  check('1  5 star buttons + tracking row', same(buttons(msgs[0]?.body.reply_markup), [stars('rf', id), ['track']]), buttons(msgs[0]?.body.reply_markup));
  check('1  button labels', same(msgs[0]?.body.reply_markup.inline_keyboard[0].map(b => b.text), ['1⭐', '2⭐', '3⭐', '4⭐', '5⭐']));

  const botId = await order(c);
  await must(patch(botId, T.kitchen, 'cooking'));
  await must(patch(botId, T.kitchen, 'ready'));
  await must(patch(botId, T.courier, 'delivering'));
  const chat = 8_000_001;
  await sql("INSERT OR REPLACE INTO staff_bot_links (chat_id, staff_id, role, branch_id, linked_at) VALUES (?, 'qa-courier', 'courier', NULL, ?)", chat, Date.now()).run();
  const staffTap = () => webhook({ update_id: 10_000 + next(), callback_query: { id: `s${next()}`, from: { id: chat }, data: `staff_status|${botId}|completed`, message: { message_id: 9, chat: { id: chat } } } }, '/webhook/staff-bot');
  // The first tap only asks for the code; the courier answers that prompt
  await staffTap();
  const codePrompt = await w.tg.waitFor(x => x.bot === 'staff' && x.body.chat_id === chat && x.body.text?.startsWith(`Yetkazish kodi: buyurtma #${botId}`));
  await webhook({ update_id: 10_000 + next(), message: { message_id: next(), chat: { id: chat }, from: { id: chat }, text: await codeOf(botId), reply_to_message: { message_id: 9, from: { id: 2, is_bot: true }, text: codePrompt?.body.text } } }, '/webhook/staff-bot');
  await waitCompleted(c.tg, botId);
  await staffTap();
  await sleep(300);
  msgs = completedMessages(c.tg, botId);
  check('1  staff-bot completion: one message with stars', msgs.length === 1 && same(buttons(msgs[0].body.reply_markup), [stars('rf', botId), ['track']]), msgs.length);

  await must(patch(id, T.admin, 'completed'));
  await sleep(300);
  check('2  repeated completion: still one message', completedMessages(c.tg, id).length === 1);
  const par = await order(c);
  await must(patch(par, T.kitchen, 'cooking'));
  await must(patch(par, T.kitchen, 'ready'));
  await Promise.all([patch(par, T.admin, 'completed'), patch(par, T.admin, 'completed'), patch(par, T.admin, 'completed')]);
  await waitCompleted(c.tg, par);
  await sleep(300);
  check('2  parallel completion: one message', completedMessages(c.tg, par).length === 1, completedMessages(c.tg, par).length);

  await must(patch(id, T.admin, 'ready'));
  await must(patch(id, T.admin, 'completed'));
  await w.tg.waitFor(() => completedMessages(c.tg, id).length === 2);
  await sleep(300);
  msgs = completedMessages(c.tg, id);
  // Closed by the admin without a code: the customer may report "not received"
  check('3  completed -> back -> completed: the second message is plain', msgs.length === 2 && msgs[1].body.text === completedText(id) && same(buttons(msgs[1].body.reply_markup), [[`nr|${id}`], ['track']]), msgs.map(m => m.body.text));

  check('4  other statuses carry no stars', customerMessages(c.tg).filter(m => !/yetkazildi!|topshirildi!/.test(m.body.text)).every(m => !JSON.stringify(m.body).includes('rf|')));
  const un = await customer({ linked: false });
  const before = w.tg.calls.length;
  const unId = await done(un);
  await sleep(300);
  check('4  no linked Telegram: nothing sent', w.tg.calls.slice(before).every(x => !(x.bot === 'customer' && JSON.stringify(x.body).includes(unId))));
  check('4  no linked Telegram: no claim', !(await survey(unId)));
  check('4  a linked customer has the claim', Boolean(await survey(id)));

  await sql('DROP TABLE rating_surveys').run();
  const dropped = await order(c);
  await must(patch(dropped, T.kitchen, 'cooking'));
  const st = await patch(dropped, T.admin, 'completed');
  await waitCompleted(c.tg, dropped);
  await sleep(300);
  msgs = completedMessages(c.tg, dropped);
  check('5  rating_surveys missing: status change still 200', st.status === 200, st.status);
  check('5  rating_surveys missing: plain message', msgs.length === 1 && msgs[0].body.text === completedText(dropped) && same(buttons(msgs[0].body.reply_markup), [[`nr|${dropped}`], ['track']]), msgs.map(m => m.body.text));
  await runSqlFile(w.db, 'migrations/0008_order_ratings.sql');

  const limited = await order(c);
  await must(patch(limited, T.kitchen, 'cooking'));
  await must(patch(limited, T.kitchen, 'ready'));
  w.tg.failNext('sendMessage', 429, { ok: false, parameters: { retry_after: 5 } }, x => x.body.chat_id === c.tg && x.body.text === completedText(limited) + SURVEY);
  await must(patch(limited, T.admin, 'completed'));
  await w.tg.waitFor(() => completedMessages(c.tg, limited).length >= 2, 20_000);
  await sleep(1500);
  msgs = completedMessages(c.tg, limited);
  check('6  429: queued and delivered once', same(msgs.map(m => m.status), [429, 200]), msgs.map(m => m.status));
  check('6  429: the delivered message keeps its buttons', msgs.length === 2 && same(msgs[1].body.reply_markup, msgs[0].body.reply_markup) && same(buttons(msgs[1].body.reply_markup), [stars('rf', limited), [`nr|${limited}`], ['track']]));
}

async function slowTelegram() {
  console.log('\n-- slow Telegram');
  const c = await customer();
  const id = await order(c);
  await must(patch(id, T.kitchen, 'cooking'));
  await must(patch(id, T.kitchen, 'ready'));
  w.tg.delayNext('sendMessage', 2000, x => x.body.chat_id === c.tg && x.body.text === completedText(id) + SURVEY);
  const started = Date.now();
  const r = await patch(id, T.admin, 'completed');
  const took = Date.now() - started;
  const msg = await waitCompleted(c.tg, id);
  check('29 slow Telegram: the status PATCH returns fast', r.status === 200 && took < 1000, `${r.status}, ${took} ms`);
  check('29 slow Telegram: answered before Telegram did', msg?.answered === false, msg?.answered);
  await sleep(2300);
  check('29 slow Telegram: the message is delivered afterwards, once', msg?.answered === true && completedMessages(c.tg, id).length === 1);
}

/** saveRating with an order object loaded BEFORE a rollback: the race the HTTP and bot checks can't see. */
async function staleOrder() {
  console.log('\n-- stale order');
  const bundle = await build({ entryPoints: [fileURLToPath(new URL('../worker/ratings.ts', import.meta.url))], bundle: true, format: 'esm', write: false, logLevel: 'silent' });
  const lib = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
  await clearLimits();
  const c = await customer();
  const who = { userId: c.id, phone: c.phone, source: 'app' };
  const id = await done(c);
  const unrated = await done(c);
  await rate(c, id, { foodStars: 4 });
  const stale = await lib.loadRatingOrder(w.db, id);
  const staleUnrated = await lib.loadRatingOrder(w.db, unrated);
  await must(patch(id, T.admin, 'ready'));
  await must(patch(unrated, T.admin, 'ready'));
  const refused = { ok: false, reason: 'not_completed' };
  const save = (o, input) => lib.saveRating(w.db, o, { ...input, ...who });
  check('30 rolled back: a courier star is refused, not "already saved"', same(await save(stale, { courierStars: 5 }), refused));
  check('30 rolled back: a comment is refused', same(await save(stale, { comment: 'kech' }), refused));
  check('30 rolled back: food + courier on a rated order is refused', same(await save(stale, { foodStars: 1, courierStars: 5 }), refused));
  check('30 rolled back: a first rating is refused', same(await save(staleUnrated, { foodStars: 5 }), refused));
  const kept = await row(id);
  check('30 rolled back: nothing was written', kept.food_stars === 4 && kept.courier_stars === null && kept.comment === null && !(await row(unrated)), kept);
  const again = await save(stale, { foodStars: 2 });
  check('30 a food star that is already there is still "already saved"', again.ok === true && again.stored === false && again.rating.foodStars === 4, again);
}

async function callbacks() {
  console.log('\n-- callbacks');
  const c = await customer();
  const id = await done(c);
  let r = await press(c, `rf|${id}|4`);
  check('7  food saved: "Rahmat! 4⭐"', r.answer === 'Rahmat! 4⭐' && !r.alert, r.answer);
  check('7  courier question', r.edits.length === 1 && r.edits[0].body.text === `${completedText(id)}\n\nTaom: 4⭐${COURIER_Q}` && r.edits[0].body.parse_mode === 'HTML', r.edits[0]?.body.text);
  check('7  courier buttons + tracking', same(buttons(r.edits[0]?.body.reply_markup), [stars('rc', id), ['track']]));
  r = await press(c, `rc|${id}|5`);
  check('7  courier saved: "Rahmat! 5⭐"', r.answer === 'Rahmat! 5⭐', r.answer);
  check('7  thanks', r.edits[0]?.body.text === `${completedText(id)}\n\nTaom: 4⭐ · Kuryer: 5⭐${THANKS}`, r.edits[0]?.body.text);
  check('7  comment button + tracking', same(buttons(r.edits[0]?.body.reply_markup), [[`rm|${id}`], ['track']]) && r.edits[0].body.reply_markup.inline_keyboard[0][0].text === '✍️ Izoh qoldirish');
  const saved = await row(id);
  check('7  row: stars, courier, source', saved.food_stars === 4 && saved.courier_stars === 5 && saved.courier_id === 'qa-courier' && saved.source === 'bot' && saved.user_id === c.id && saved.branch_id === 'b-buv-markaz', saved);

  const pick = await done(c, { pickup: true });
  r = await press(c, `rf|${pick}|3`);
  check('7  pickup: straight to thanks', r.edits[0]?.body.text === `${completedText(pick, true)}\n\nTaom: 3⭐${THANKS}` && same(buttons(r.edits[0].body.reply_markup), [[`rm|${pick}`], ['track']]), r.edits[0]?.body.text);
  const noCourier = await done(c, { courier: null });
  r = await press(c, `rf|${noCourier}|2`);
  check('7  delivery without a courier: straight to thanks', r.edits[0]?.body.text === `${completedText(noCourier)}\n\nTaom: 2⭐${THANKS}`, r.edits[0]?.body.text);
  r = await press(c, `rc|${noCourier}|5`);
  check('7  no courier: a courier star is refused', r.alert && (await row(noCourier)).courier_stars === null, r.answer);

  r = await press(c, `rf|${id}|4`);
  check('8  double tap: already saved', r.answer === 'Bahoyingiz avval saqlangan: 4⭐', r.answer);
  r = await press(c, `rf|${id}|1`);
  check('8  a different star later: first value kept', r.answer === 'Bahoyingiz avval saqlangan: 4⭐' && (await row(id)).food_stars === 4, r.answer);
  r = await press(c, `rc|${id}|1`);
  check('8  courier: first value kept', r.answer === 'Bahoyingiz avval saqlangan: 5⭐' && (await row(id)).courier_stars === 5, r.answer);
  const par = await done(c);
  for (const kind of ['rf', 'rc']) {
    const column = kind === 'rf' ? 'food_stars' : 'courier_stars';
    const rs = await Promise.all([5, 2].map(n => tap(c, `${kind}|${par}|${n}`)));
    await sleep(100);
    const value = (await row(par))[column];
    const seen = w.tg.calls.filter(x => x.method === 'answerCallbackQuery').slice(-2).map(x => x.body.text).sort();
    check(`8  parallel ${kind} taps: one value, one "Rahmat", one "already saved"`, rs.length === 2 && same(seen, [`Bahoyingiz avval saqlangan: ${value}⭐`, `Rahmat! ${value}⭐`]), { value, seen });
  }
  check('8  parallel taps: one row', (await sql('SELECT COUNT(*) as n FROM order_ratings WHERE order_id = ?', par).first()).n === 1);

  const fresh = await done(c);
  r = await press(c, `rc|${fresh}|5`);
  check('9  courier before food: nothing saved, food question again', !(await row(fresh)) && r.edits[0]?.body.text === completedText(fresh) + SURVEY, r.edits[0]?.body.text);
  r = await press(c, `rm|${fresh}`);
  check('9  comment before food: nothing saved, no prompt', !(await row(fresh)) && r.sends.length === 0 && r.edits.length === 1);
  for (const data of [`rf|${fresh}|0`, `rf|${fresh}|6`, 'rf|a b|3', 'rf|ab|3', `rf|${'x'.repeat(41)}|3`, `rf|${fresh}|3|x`]) {
    r = await press(c, data);
    check(`9  "${data.slice(0, 30)}" is a stale button`, r.answer === 'Bu xabar eskirgan. /start ni bosing.' && r.edits.length === 0, r.answer);
  }
  check('9  nothing saved for bad stars', !(await row(fresh)));
  r = await press(c, 'rf|JG-NOSUCHORDER|3');
  check('9  unknown order: alert, nothing saved', r.alert && r.answer === 'Buyurtma topilmadi.' && !(await row('JG-NOSUCHORDER')), r.answer);

  const other = await customer();
  r = await press(other, `rf|${fresh}|5`);
  check("10 another user's tap: alert", r.alert && r.answer === 'Bu buyurtma sizga tegishli emas.', r.answer);
  check('10 nothing saved, no edit', !(await row(fresh)) && r.edits.length === 0 && r.markups.length === 0);

  await must(patch(fresh, T.admin, 'ready'));
  r = await press(c, `rf|${fresh}|5`);
  check('11 rolled back: alert', r.alert && r.answer === 'Buyurtma hali yakunlanmagan.', r.answer);
  check('11 rolled back: buttons kept, nothing saved', r.edits.length === 0 && r.markups.length === 0 && !(await row(fresh)));
  await must(patch(fresh, T.admin, 'cancelled'));
  r = await press(c, `rf|${fresh}|5`);
  check('11 cancelled: alert', r.alert && r.answer === 'Buyurtma bekor qilingan.', r.answer);
  check('11 cancelled: rating buttons removed, tracking kept', r.markups.length === 1 && same(buttons(r.markups[0].body.reply_markup), [['track']]) && !(await row(fresh)));

  const err = await done(c);
  await sql('DROP TABLE order_ratings').run();
  r = await press(c, `rf|${err}|5`);
  check('12 DB error: one answer with the error alert', r.answers.length === 1 && r.alert && r.answer === "Xatolik yuz berdi. Qayta urinib ko'ring." && r.edits.length === 0, r.answer);
  await runSqlFile(w.db, 'migrations/0008_order_ratings.sql');
  w.tg.failNext('editMessageText', 400, { ok: false, description: 'Bad Request: message is not modified' });
  r = await press(c, `rf|${err}|5`);
  check('12 failed edit: one answer, rating saved', r.answers.length === 1 && r.answer === 'Rahmat! 5⭐' && r.edits[0]?.status === 400 && (await row(err)).food_stars === 5);
  const noMsg = await done(c);
  r = await press(c, `rf|${noMsg}|4`, { noMessage: true });
  check('12 callback without a message: saved and answered, no edit', r.answer === 'Rahmat! 4⭐' && r.edits.length === 0 && (await row(noMsg)).food_stars === 4);

  const twice = await done(c);
  const updateId = 10_000 + next();
  await press(c, `rf|${twice}|5`, { updateId });
  r = await tap(c, `rf|${twice}|5`, { updateId });
  check('13 same update_id twice: processed once', r.calls.length === 0, r.calls.map(x => x.method));
  r = await press(c, 'cb_branches');
  check('13 old cb_* button still works', r.answer === undefined && r.sends.length === 1 && r.sends[0].body.text.includes('restoranlari'));
  r = await press(c, 'something_else');
  check('13 unknown button: stale notice', r.alert && r.answer === 'Bu xabar eskirgan. /start ni bosing.', r.answer);
  check('12 exactly one answerCallbackQuery for every press', answerCounts.length > 20 && answerCounts.every(a => a.n === 1), answerCounts.filter(a => a.n !== 1));
}

async function comments() {
  console.log('\n-- comment');
  const c = await customer();
  const rated = async () => {
    const id = await done(c);
    await press(c, `rf|${id}|5`);
    return id;
  };
  const comment = async id => (await row(id))?.comment;

  const id = await rated();
  await press(c, `rc|${id}|5`);
  let r = await press(c, `rm|${id}`);
  check('14 rm sends the prompt with ForceReply', r.sends.length === 1 && r.sends[0].body.text === promptText(id) && r.sends[0].body.reply_markup.force_reply === true && r.sends[0].body.reply_markup.input_field_placeholder === 'Fikringizni yozing', r.sends[0]?.body);
  let out = await say(c, { text: 'Juda mazali' });
  check('14 plain text is not a comment', (await comment(id)) === null && out.length === 1 && !out[0].body.text.includes('Izoh'), out.map(x => x.body.text));
  out = await say(c, replyTo(id, { text: 'Juda mazali' }));
  check('14 a reply is saved', (await comment(id)) === 'Juda mazali');
  check('14 confirmation with the keyboard restored', out.length === 1 && out[0].body.text === '✅ Izohingiz saqlandi. Rahmat!' && Array.isArray(out[0].body.reply_markup?.keyboard), out[0]?.body);
  r = await press(c, `rm|${id}`);
  check('14 rm after a comment: "already saved", no prompt', r.answer === 'Izohingiz avval saqlangan' && r.sends.length === 0, r.answer);
  check('14 thanks no longer has the comment button', same(buttons(r.edits[0]?.body.reply_markup), [['track']]), buttons(r.edits[0]?.body.reply_markup));

  const id2 = await rated();
  for (const [label, extra] of [
    ['command', { text: '/status' }],
    ['menu "Buyurtma berish"', { text: '🍔 Buyurtma berish' }],
    ['menu text without the icon', { text: 'Buyurtma berish' }],
    ['menu "Buyurtmalarim"', { text: '📦 Buyurtmalarim' }],
    ['menu "Aksiyalar"', { text: '🎁 Aksiyalar' }],
    ['contact', { contact: { user_id: c.tg, phone_number: c.phone } }],
    ['photo', { photo: [{ file_id: 'x' }], caption: 'rasm' }],
  ]) {
    await say(c, replyTo(id2, extra));
    check(`15 ${label} as a reply is not saved`, (await comment(id2)) === null, await comment(id2));
  }

  out = await say(c, replyTo(id2, { text: 'a'.repeat(501) }));
  check('16 501 characters: explained and asked again', (await comment(id2)) === null && out.length === 2 && out[0].body.text === 'Izoh juda uzun. 500 belgigacha qisqartirib, qayta yuboring.' && out[1].body.text === promptText(id2) && out[1].body.reply_markup.force_reply === true, out.map(x => x.body.text));
  await say(c, replyTo(id2, { text: 'b'.repeat(500) }));
  check('16 500 characters accepted', (await comment(id2)) === 'b'.repeat(500));
  out = await say(c, replyTo(id2, { text: 'boshqa izoh' }));
  check('16 a second comment does not overwrite', (await comment(id2)) === 'b'.repeat(500) && out[0]?.body.text === 'Izohingiz avval saqlangan', out[0]?.body.text);

  const id3 = await rated();
  const other = await customer();
  out = await say(other, replyTo(id3, { text: 'begona' }));
  check("17 another user's order id: not saved", (await comment(id3)) === null && out[0]?.body.text === 'Bu buyurtma sizga tegishli emas.', out[0]?.body.text);
  out = await say(c, replyTo('JG-NOSUCHORDER', { text: 'soxta' }));
  check('17 unknown order id: not saved', out[0]?.body.text === 'Bu buyurtma sizga tegishli emas.' && !(await row('JG-NOSUCHORDER')), out[0]?.body.text);
  await say(c, replyTo(id3, { text: 'odamga javob' }, false));
  check('17 reply to a non-bot message: not saved', (await comment(id3)) === null);
  const from = w.tg.calls.length;
  await say(c, replyTo(id3, { text: '<b>&x</b>' }));
  await press(c, `rm|${id3}`);
  await press(c, `rc|${id3}|5`);
  check('17 HTML is stored raw', (await comment(id3)) === '<b>&x</b>');
  check('17 and never sent unescaped', !JSON.stringify(w.tg.calls.slice(from)).includes('<b>&x'));
  const id4 = await rated();
  await must(patch(id4, T.admin, 'ready'));
  out = await say(c, replyTo(id4, { text: 'kech' }));
  check('17 reply for a rolled back order: not saved', (await comment(id4)) === null && out[0]?.body.text === 'Buyurtma hali yakunlanmagan.', out[0]?.body.text);
}

async function apiTests() {
  console.log('\n-- API');
  const c = await customer();
  const id = await done(c);
  const is = async (label, promise, status, code) => {
    const r = await promise;
    check(`18 ${label}: ${status}${code ? ` ${code}` : ''}`, r.status === status && (!code || r.data?.code === code) && (status === 200 || typeof r.data?.errorRu === 'string'), `${r.status} ${JSON.stringify(r.data)}`);
    return r;
  };
  await clearLimits();
  await is('no session', rate(null, id, { foodStars: 5 }), 401);
  await is('staff session (admin)', rate(T.admin, id, { foodStars: 5 }), 403);
  await is('staff session (courier)', rate(T.courier, id, { foodStars: 5 }), 403);

  await sql('INSERT OR REPLACE INTO rate_limits (key, count, window_start) VALUES (?, 20, ?)', `rating:${c.id}`, Date.now()).run();
  await is('21st request of a customer in 10 minutes', rate(c, id, { foodStars: 5 }), 429);
  const ipKey = (await sql("SELECT key FROM rate_limits WHERE key LIKE 'rating-ip:%'").first())?.key;
  await clearLimits();
  await sql('INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1000, ?)', ipKey, Date.now()).run();
  await is('IP flood limit', rate(c, id, { foodStars: 5 }), 429);
  await clearLimits();

  for (const [label, body] of [
    ['stars "5"', { foodStars: '5' }],
    ['stars 0', { foodStars: 0 }],
    ['stars 6', { foodStars: 6 }],
    ['stars 4.5', { foodStars: 4.5 }],
    ['stars null', { foodStars: null }],
    ['stars true', { foodStars: true }],
    ['courierStars "5"', { foodStars: 5, courierStars: '5' }],
    ['courierStars 2.5', { foodStars: 5, courierStars: 2.5 }],
    ['nothing sent', {}],
    ['only an empty comment', { comment: '   ' }],
    ['comment number', { foodStars: 5, comment: 5 }],
    ['comment null', { foodStars: 5, comment: null }],
    ['comment 501', { foodStars: 5, comment: 'a'.repeat(501) }],
    ['courier star without a rating row', { courierStars: 5 }],
    ['comment without a rating row', { comment: 'x' }],
  ]) {
    await clearLimits();
    await is(label, rate(c, id, body), 400);
  }
  await clearLimits();
  await is('order not found', rate(c, 'JG-NOSUCHORDER', { foodStars: 5 }), 404);
  const other = await customer();
  await is('not the owner', rate(other, id, { foodStars: 5 }), 403);
  const open = await order(c);
  await is('not completed', rate(c, open, { foodStars: 5 }), 409, 'NOT_COMPLETED');
  const pick = await done(c, { pickup: true });
  await is('courier star on a pickup order', rate(c, pick, { foodStars: 5, courierStars: 5 }), 400);
  const noCourier = await done(c, { courier: null });
  await is('courier star without a courier', rate(c, noCourier, { foodStars: 5, courierStars: 5 }), 400);
  check('18 refused requests saved nothing', !(await row(id)) && !(await row(open)) && !(await row(pick)) && !(await row(noCourier)));
  await clearLimits();
  let r = await rate(c, pick, { foodStars: 5, comment: '   ' });
  check('18 an empty comment becomes null', r.status === 200 && r.data.rating.comment === null && (await row(pick)).comment === null && r.data.canRateCourier === false, r.data);
  r = await rate(c, noCourier, { foodStars: 5, comment: `  ${'z'.repeat(500)}  ` });
  check('18 500 characters after trim accepted', r.status === 200 && r.data.rating.comment === 'z'.repeat(500), r.status);

  r = await rate(c, id, { foodStars: 3 });
  check('19 food only', r.status === 200 && same(r.data, { success: true, rating: { foodStars: 3, courierStars: null, comment: null }, canRateCourier: true, alreadyRated: false }), r.data);
  check('19 source is app', (await row(id)).source === 'app');
  r = await rate(c, id, { courierStars: 4 });
  check('19 then courier only', r.status === 200 && r.data.alreadyRated === false && same(r.data.rating, { foodStars: 3, courierStars: 4, comment: null }), r.data);
  r = await rate(c, id, { foodStars: 1, courierStars: 1 });
  check('19 a repeat: alreadyRated, values unchanged', r.status === 200 && r.data.alreadyRated === true && same(r.data.rating, { foodStars: 3, courierStars: 4, comment: null }), r.data);
  r = await rate(c, id, { comment: 'yaxshi' });
  check('19 a comment can still be added', r.data.alreadyRated === false && r.data.rating.comment === 'yaxshi', r.data);
  r = await rate(c, id, { comment: 'boshqa' });
  check('19 and is not overwritten', r.data.alreadyRated === true && r.data.rating.comment === 'yaxshi', r.data);

  await clearLimits();
  const mix = await done(c);
  await press(c, `rf|${mix}|2`);
  r = await rate(c, mix, { courierStars: 5 });
  check('20 bot food + app courier merge', same(r.data?.rating, { foodStars: 2, courierStars: 5, comment: null }), r.data);
  const mix2 = await done(c);
  await rate(c, mix2, { foodStars: 4 });
  await press(c, `rc|${mix2}|3`);
  const m2 = await row(mix2);
  check('20 app food + bot courier merge', m2.food_stars === 4 && m2.courier_stars === 3, m2);
  await clearLimits();
  const par = await done(c);
  const rs = await Promise.all([1, 2, 3, 4, 5].map(n => rate(c, par, { foodStars: n, courierStars: n })));
  const stored = await row(par);
  check('20 parallel POSTs: all 200, one of them stored', rs.every(x => x.status === 200) && rs.filter(x => !x.data.alreadyRated).length === 1, rs.map(x => `${x.status}/${x.data?.alreadyRated}`));
  check('20 parallel POSTs: one row, everyone sees it', (await sql('SELECT COUNT(*) as n FROM order_ratings WHERE order_id = ?', par).first()).n === 1 && rs.every(x => x.data.rating.foodStars === stored.food_stars && x.data.rating.courierStars === stored.food_stars));

  await clearLimits();
  const redo = await done(c);
  await rate(c, redo, { foodStars: 5 });
  check('21 no courier is stored with the food star', (await row(redo)).courier_id === null);
  await must(patch(redo, T.admin, 'ready'));
  await must(patch(redo, T.courier2, 'delivering'));
  await must(handOver(redo, T.courier2));
  await rate(c, redo, { courierStars: 5 });
  check('21 the star goes to the courier who delivered', (await row(redo)).courier_id === T.courier2Id, (await row(redo)).courier_id);
  await must(patch(redo, T.admin, 'ready'));
  await must(patch(redo, T.courier, 'delivering'));
  await must(handOver(redo, T.courier));
  await rate(c, redo, { courierStars: 1, comment: 'x' });
  check('21 a stored courier star and its courier never move', (await row(redo)).courier_id === T.courier2Id && (await row(redo)).courier_stars === 5);

  const p = await order(c);
  const pr = await patch(p, c.token, 'cancelled');
  check('22 PATCH /api/orders/:id still works', pr.status === 200, `${pr.status} ${pr.data?.error}`);
  const put = await api(`/api/orders/${p}`, { method: 'PUT', token: T.admin, body: { note: 'qa' } });
  check('22 PUT still works', put.status === 200, put.status);
  const del = await api(`/api/orders/${p}`, { method: 'DELETE', token: T.admin });
  check('22 DELETE is still refused with 405', del.status === 405, del.status);
}

async function visibility() {
  console.log('\n-- visibility and admin');
  await clearLimits();
  const c = await customer();
  const key = `rt-replay-${Date.now()}`;
  const id = await order(c, { key });
  await deliver(c, id);

  const first = await api('/api/orders', { token: c.token });
  const before = first.data.find(o => o.id === id);
  check('23 owner: canRateCourier true, no rating yet', before.canRateCourier === true && !('rating' in before), before);
  const tag = first.headers.get('ETag');
  check('24 unchanged list answers 304', (await api('/api/orders', { token: c.token, headers: { 'If-None-Match': tag } })).status === 304);
  await rate(c, id, { foodStars: 4, courierStars: 5, comment: 'zor' });
  const after = await api('/api/orders', { token: c.token, headers: { 'If-None-Match': tag } });
  check('24 the ETag changes after a rating', after.status === 200 && after.headers.get('ETag') !== tag, after.status);

  const expected = { foodStars: 4, courierStars: 5, comment: 'zor' };
  const mine = after.data.find(o => o.id === id);
  check('23 owner sees the rating', same(mine.rating, expected), mine.rating);
  check('23 owner gets no courier details', !['courierId', 'courierName', 'courierPhone', 'courierPayout', 'isPaid'].some(k => k in mine), Object.keys(mine));
  const byIds = (await api(`/api/orders?ids=${id}`, { token: c.token })).data[0];
  check('23 owner poll by ids: rating too', same(byIds?.rating, expected) && byIds.canRateCourier === true, byIds);
  const adminView = (await api('/api/orders', { token: T.admin })).data.find(o => o.id === id);
  check('23 admin sees the rating, no canRateCourier', same(adminView?.rating, expected) && !('canRateCourier' in adminView), adminView?.rating);
  const hidden = o => o && !('rating' in o) && !('canRateCourier' in o);
  check('23 restaurant does not see it', hidden((await api('/api/orders', { token: T.kitchen })).data.find(o => o.id === id)));
  const open = await order(c);
  await must(patch(open, T.kitchen, 'cooking'));
  const courierList = (await api('/api/orders', { token: T.courier })).data;
  check('23 courier does not see ratings', courierList.length > 0 && courierList.every(hidden));
  check('23 anonymous does not see it', hidden((await api(`/api/orders?ids=${id}`)).data[0]));
  await clearLimits();
  const replay = await api('/api/orders', { method: 'POST', token: c.token, headers: { 'Idempotency-Key': key }, body: { items: [{ product: { id: 'lavash-1' }, quantity: 1 }] } });
  check('23 createOrder replay does not carry it', replay.data?.replayed === true && hidden(replay.data.order), replay.data);
  const pickup = await done(c, { pickup: true });
  check('23 pickup: canRateCourier false', (await myOrders(c)).find(o => o.id === pickup).canRateCourier === false);

  await sql('DELETE FROM order_ratings').run();
  await clearLimits();
  const a = await done(c);
  const b = await done(c);
  const cancelled = await done(c);
  const rolled = await done(c);
  await rate(c, a, { foodStars: 5, courierStars: 4 });
  await sleep(10);
  await rate(c, b, { foodStars: 2, comment: 'ikkinchi' });
  await sleep(10);
  await rate(c, a, { comment: 'birinchi' });
  await rate(c, cancelled, { foodStars: 1, courierStars: 1, comment: 'bekor' });
  await rate(c, rolled, { foodStars: 1, courierStars: 1, comment: 'qaytgan' });
  await must(patch(cancelled, T.admin, 'cancelled'));
  await must(patch(rolled, T.admin, 'ready'));
  let r = await api('/api/admin/ratings', { token: T.admin });
  const br = r.data?.branches || [];
  check('25 branch average and count', r.status === 200 && br.length === 1 && br[0].branchId === 'b-buv-markaz' && br[0].name === 'JanGO Buvayda Markaz' && br[0].avg === 3.5 && br[0].count === 2, br);
  const co = r.data?.couriers || [];
  check('25 courier average and count', co.length === 1 && co[0].courierId === 'qa-courier' && co[0].name === 'QA Kuryer' && co[0].avg === 4 && co[0].count === 1, co);
  const last = r.data?.latest || [];
  check('25 latest: only comments of completed orders', last.length === 2 && last.every(x => [a, b].includes(x.orderId)), last);
  const la = last.find(x => x.orderId === a);
  check('25 latest: fields', la?.comment === 'birinchi' && la.foodStars === 5 && la.courierStars === 4 && la.createdAt === (await row(a)).created_at, la);
  check('25 latest is sorted by when the rating was made, not by the last change', same(last.map(x => x.orderId), [b, a]), last.map(x => x.comment));
  check('25 anonymous: 401', (await api('/api/admin/ratings')).status === 401);
  for (const [label, token] of [['customer', c.token], ['restaurant', T.kitchen], ['courier', T.courier]]) {
    check(`25 ${label}: 403`, (await api('/api/admin/ratings', { token })).status === 403);
  }
  check('23 no response contains ratingJson', bodies.length > 100 && !bodies.some(t => t.includes('ratingJson')));
}

async function sets() {
  console.log('\n-- sets');
  const cats = (await api('/api/categories')).data;
  const kombo = cats.find(x => x.id === 'kombo');
  check('26 the category exists', kombo?.nameUz === 'Setlar' && kombo.nameRu === 'Сеты', kombo);
  const products = async () => (await api('/api/products')).data;
  const set = async id => (await products()).find(p => p.id === id);
  const all = (await products()).filter(p => p.categoryId === 'kombo');
  const want = {
    'kombo-lavash': ['Lavash set', 'Лаваш сет', 55000, 61000],
    'kombo-tovuq': ['Tovuqli set', 'Куриный сет', 53000, 59000],
    'kombo-burger': ['Burger set', 'Бургер сет', 57000, 63000],
    'kombo-oila': ['Oilaviy set', 'Семейный сет', 169000, 190000],
  };
  check('26 4 sets with titles, prices and old prices', all.length === 4 && all.every(p => same([p.titleUz, p.titleRu, p.price, p.oldPrice], want[p.id])), all.map(p => [p.id, p.price, p.oldPrice]));
  const price = async id => (await set(id)).price;
  const sum = async parts => (await Promise.all(parts.map(async ([id, n]) => n * (await price(id))))).reduce((x, y) => x + y, 0);
  check('26 old prices equal the seed sums', (await sum([['lavash-1', 1], ['gazaklar-1', 1], ['ichimlik-1', 1]])) === 61000 && (await sum([['lavash-2', 1], ['gazaklar-1', 1], ['ichimlik-1', 1]])) === 59000 && (await sum([['chizzi-2', 1], ['gazaklar-1', 1], ['ichimlik-1', 1]])) === 63000 && (await sum([['lavash-1', 2], ['lavash-2', 2], ['gazaklar-1', 2], ['ichimlik-1', 2]])) === 190000);
  check('26 descriptions, in stock, no badge, main item photo and branch', all.every(p => p.descriptionUz.startsWith('Tarkibi: ') && p.descriptionRu.startsWith('Состав: ') && p.inStock && !p.badge) && (await set('kombo-burger')).image === (await set('chizzi-2')).image && (await set('kombo-lavash')).branchId === (await set('lavash-1')).branchId);

  const buyer = await customer();
  await clearLimits();
  const family = await api('/api/orders', {
    method: 'POST',
    token: buyer.token,
    headers: { 'Idempotency-Key': `rt-oila-${Date.now()}` },
    body: { items: [{ product: { id: 'kombo-oila' }, quantity: 1 }], deliveryType: 'pickup', paymentMethod: 'cash', branchId: 'b-buv-markaz', customerName: 'QA' },
  });
  check('26 ordering kombo-oila charges 169000', family.status === 200 && family.data.order.subtotal === 169000 && family.data.order.total === 169000, `${family.status} ${family.data?.order?.total}`);

  await sql("UPDATE products SET price = 65000 WHERE id = 'kombo-lavash'").run();
  await runSqlFile(w.db, 'migrations/0009_combo_sets.sql');
  check('26 re-running 0009 keeps an edited price', (await price('kombo-lavash')) === 65000 && (await products()).filter(p => p.categoryId === 'kombo').length === 4);

  const original = (await set('lavash-1')).image;
  await sql("UPDATE products SET image = 'data:image/png;base64,AAAA' WHERE id = 'lavash-1'").run();
  await sql("DELETE FROM products WHERE id IN ('kombo-lavash', 'kombo-oila')").run();
  await runSqlFile(w.db, 'migrations/0009_combo_sets.sql');
  const fb = [await set('kombo-lavash'), await set('kombo-oila')];
  check('26 a data: main photo falls back to the lavash photo', fb.every(p => p.image === 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=600&auto=format&fit=crop&q=80'), fb.map(p => p.image.slice(0, 80)));
  await sql("UPDATE products SET image = ? WHERE id = 'lavash-1'", original).run();

  const c = await customer();
  await sql("UPDATE products SET price = 64000 WHERE id = 'kombo-lavash'").run();
  await clearLimits();
  const r = await api('/api/orders', {
    method: 'POST',
    token: c.token,
    headers: { 'Idempotency-Key': `rt-set-${Date.now()}` },
    body: { items: [{ product: { id: 'kombo-lavash', price: 1 }, quantity: 2, totalItemPrice: 2 }], deliveryType: 'pickup', paymentMethod: 'cash', branchId: 'b-buv-markaz', customerName: 'QA' },
  });
  check('26 ordering a set charges the database price', r.status === 200 && r.data.order.subtotal === 128000 && r.data.order.total === 128000, `${r.status} ${r.data?.order?.total}`);

  await sql("UPDATE products SET old_price = 70000, badge = 'hit', branch_id = 'b-buv-markaz' WHERE id = 'kombo-tovuq'").run();
  const p = await set('kombo-tovuq');
  const put = await api('/api/products/kombo-tovuq', {
    method: 'PUT',
    token: T.admin,
    body: { categoryId: p.categoryId, titleUz: p.titleUz, titleRu: p.titleRu, descriptionUz: p.descriptionUz, descriptionRu: p.descriptionRu, price: 60000, oldPrice: p.oldPrice, image: p.image },
  });
  const e = await set('kombo-tovuq');
  check('26 admin PUT keeps old_price, badge and branch', put.status === 200 && e.price === 60000 && e.oldPrice === 70000 && e.badge === 'hit' && e.branchId === 'b-buv-markaz', e);
}

async function workerTablesFirst() {
  console.log('\n-- 0008 after the worker');
  const main = w;
  const other = await startLocalWorker({ skipMigrations: ['0008'] });
  const columns = async (db, t) => (await db.prepare(`SELECT name, type, "notnull" as nn, pk FROM pragma_table_info('${t}')`).all()).results;
  const made = [await columns(other.db, 'order_ratings'), await columns(other.db, 'rating_surveys')];
  check('27 the worker creates both tables', made[0].length === 11 && made[1].length === 2, made.map(x => x.length));
  let error = '';
  await runSqlFile(other.db, 'migrations/0008_order_ratings.sql').catch(e => (error = e.message));
  check('27 0008 succeeds afterwards', !error, error);
  check('27 same columns as the migration creates', same(made, [await columns(main.db, 'order_ratings'), await columns(main.db, 'rating_surveys')]), made);
  await sleep(100);
  check('28 second worker: nothing but the fake Telegram', other.tg.leaks.length === 0, other.tg.leaks);
  await other.dispose();
}

// ------------------------------------------------------------------ run
async function main() {
  w = await startLocalWorker();
  try {
    T.admin = (await seedStaff(w)).admin;
    T.kitchen = await login(ACCOUNTS.restaurant);
    T.courier = await login(ACCOUNTS.courier);
    const second = { login: 'qa_courier2', pass: 'Local-Courier2-2026x' };
    T.courier2Id = 'qa-courier2';
    await must(api('/api/staff', { method: 'POST', token: T.admin, body: { id: T.courier2Id, role: 'courier', ...second, name: 'QA Kuryer 2', phone: '+998900000013' } }));
    T.courier2 = await login(second);

    for (const scenario of [surveys, slowTelegram, staleOrder, callbacks, comments, apiTests, visibility, sets, workerTablesFirst]) {
      try {
        await scenario();
      } catch (e) {
        check(`${scenario.name} stopped with an error`, false, e.stack || e.message);
      }
    }
    await sleep(500);
    check('28 no request to any host except the fake Telegram', w.tg.leaks.length === 0 && w.tg.calls.length > 50, w.tg.leaks);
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
