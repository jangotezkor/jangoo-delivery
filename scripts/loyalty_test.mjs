// Cashback / J-Coins switch (LOYALTY_ENABLED), see docs/LOYALTY.md (LOCAL ONLY).
//
//   node scripts/loyalty_test.mjs seed    # worker with LOYALTY_ENABLED:true  -> writes .wrangler/loyalty-seed.json
//   node scripts/loyalty_test.mjs off     # worker with LOYALTY_ENABLED:false (default), once per seed
//   node scripts/loyalty_test.mjs on      # worker with LOYALTY_ENABLED:true again, after "off"
//
// Same local D1 for all three runs. The worker needs OTP_DEV_MODE=true. Check 12 (Telegram contact) needs
// TELEGRAM_WEBHOOK_SECRET in the env. The admin login comes from QA_ADMIN_LOGIN / QA_ADMIN_PASS or
// scripts/local-test-accounts.md; no password is stored here. One admin login per run.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
const MODE = process.argv[2] || 'off';
if (!['seed', 'off', 'on'].includes(MODE)) {
  console.error('Usage: node scripts/loyalty_test.mjs <seed|off|on>');
  process.exit(2);
}

const here = dirname(fileURLToPath(import.meta.url));
const SEED_FILE = join(here, '..', '.wrangler', 'loyalty-seed.json');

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
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? `  (${detail})` : ''}`);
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

const rand = () => Math.random().toString(36).slice(2, 10);
const randPhone = () => `+99890${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`;
const newKey = () => `loy-${Date.now().toString(36)}-${rand()}`;

async function login(phone = randPhone()) {
  const sent = await api('/api/auth/send-otp', { method: 'POST', body: { phone } });
  if (!sent.data?.demoCode) throw new Error(`send-otp gave no demoCode (${sent.status}): start the local worker with OTP_DEV_MODE=true`);
  const v = await api('/api/auth/verify-otp', { method: 'POST', body: { phone, code: sent.data.demoCode, name: 'Loyalty Test' } });
  const token = v.data?.token || v.data?.user?.token;
  if (!token) throw new Error(`verify-otp failed (${v.status})`);
  return { phone, token, id: v.data?.user?.id };
}

let admin = '';
let product = null;

const coinsOf = async c => (await api('/api/auth/me', { token: c.token })).data?.user?.coins;
const settings = async () => (await api('/api/settings')).data || {};
const setSettings = body => api('/api/settings', { method: 'POST', token: admin, body });
const patchCustomer = (id, body) => api(`/api/customers/${id}`, { method: 'PATCH', token: admin, body });
const customerRow = async phone => ((await api('/api/customers', { token: admin })).data || []).find(c => c.phone === phone);

function place(cust, { key = newKey(), coinsUsed = 0, qty = 2, promoCode } = {}) {
  return api('/api/orders', {
    method: 'POST',
    token: cust.token,
    headers: { 'Idempotency-Key': key },
    body: {
      items: [{ product: { id: product.id }, quantity: qty }],
      deliveryType: 'pickup',
      paymentMethod: 'cash',
      branchId: 'b-buv-markaz',
      customerName: 'Loyalty Test',
      promoCode,
      coinsUsed,
      clientRequestId: key,
    },
  });
}

const setStatus = (id, status, extra = {}) => api(`/api/orders/${id}`, { method: 'PATCH', token: admin, body: { status, ...extra } });
const cancel = id => setStatus(id, 'cancelled', { cancelReason: 'loyalty_test' });
const reopen = id => setStatus(id, 'cooking', { reopen: true });
async function complete(id, from = 'received') {
  const steps = ['cooking', 'ready', 'completed'];
  for (const s of steps.slice(steps.indexOf(from) + 1)) {
    const r = await setStatus(id, s);
    if (r.status !== 200) return r;
  }
  return { status: 200 };
}

function readSeed() {
  try {
    return JSON.parse(readFileSync(SEED_FILE, 'utf8'));
  } catch {
    return null;
  }
}
const writeSeed = data => {
  mkdirSync(dirname(SEED_FILE), { recursive: true });
  writeFileSync(SEED_FILE, JSON.stringify(data, null, 2));
};

// ------------------------------------------------------------------ seed (loyalty on)
async function seed() {
  const percent = Number((await settings()).cashbackPercent);
  if (!(percent > 0)) throw new Error('cashbackPercent is 0 in the local database: set it above 0 first');

  const make = async (label, coinsUsed) => {
    const c = await login();
    check(`${label}: new customer has 10000`, (await coinsOf(c)) === 10000);
    const key = newKey();
    const r = await place(c, { key, coinsUsed });
    check(`${label}: order accepted`, r.status === 200, `${r.status} ${r.data?.error || ''}`);
    return { c, row: { phone: c.phone, orderId: r.data?.orderId, key, used: coinsUsed, subtotal: r.data?.order?.subtotal } };
  };

  const a = await make('A', 1000);
  const b = await make('B', 1000);
  check('B: cancelled', (await cancel(b.row.orderId)).status === 200);
  const cc = await make('C', 0);
  check('C: completed', (await complete(cc.row.orderId)).status === 200);
  const d = await make('D', 0);

  for (const x of [a, b, cc, d]) x.row.coins = await coinsOf(x.c);
  cc.row.cashback = cc.row.coins - 10000;
  check('A: coins spent', a.row.coins === 9000, a.row.coins);
  check('B: coins returned', b.row.coins === 10000, b.row.coins);
  check('C: cashback paid', cc.row.cashback === Math.round((cc.row.subtotal * percent) / 100) && cc.row.cashback > 0, cc.row.cashback);
  if (!failures) writeSeed({ percent, A: a.row, B: b.row, C: cc.row, D: d.row });
}

// ------------------------------------------------------------------ off
async function off() {
  const s = readSeed();
  if (!s || s.after) {
    check('seed file is fresh: run "node scripts/loyalty_test.mjs seed" first (worker with LOYALTY_ENABLED:true)', false);
    return;
  }

  // 1
  check('1  loyaltyEnabled is false', (await settings()).loyaltyEnabled === false);
  const forced = await setSettings({ loyaltyEnabled: true });
  check('1  POST loyaltyEnabled:true does not turn it on', forced.status === 200 && forced.data?.settings?.loyaltyEnabled === false && (await settings()).loyaltyEnabled === false, forced.status);

  // 2
  check('2  new OTP customer has 0', (await coinsOf(await login())) === 0);
  const manualPhone = randPhone();
  const manual = await api('/api/customers', { method: 'POST', token: admin, body: { name: 'Loyalty Manual', phone: manualPhone, coins: 10000 } });
  check('2  customer added by the admin with coins:10000 has 0', manual.status === 200 && manual.data?.customer?.coins === 0 && (await customerRow(manualPhone))?.coins === 0, manual.status);
  if (manual.data?.customer?.id) await api(`/api/customers/${manual.data.customer.id}`, { method: 'DELETE', token: admin });

  // 3
  const d = await login(s.D.phone);
  const promoId = `pr-loy-${Date.now().toString(36)}`;
  const code = `LOY${Date.now().toString(36).toUpperCase()}`;
  await api('/api/promos', { method: 'POST', token: admin, body: { id: promoId, code, discountType: 'fixed', discountValue: 1000, minOrderAmount: 0, maxUses: 500, isActive: true, oncePerUser: true, descriptionUz: 'test' } });
  try {
    const promoUsed = async () => ((await api('/api/promos', { token: admin })).data || []).find(p => p.id === promoId)?.usedCount;
    const orderCount = async () => ((await api('/api/orders', { token: d.token })).data || []).length;
    const before = { coins: await coinsOf(d), used: await promoUsed(), orders: await orderCount() };
    const key = newKey();
    const rej = await place(d, { key, coinsUsed: 1000, promoCode: code });
    check('3  order with coins: 409 LOYALTY_DISABLED with errorRu', rej.status === 409 && rej.data?.code === 'LOYALTY_DISABLED' && typeof rej.data?.errorRu === 'string', `${rej.status} ${rej.data?.code}`);
    const same = (await coinsOf(d)) === before.coins && (await promoUsed()) === before.used && (await orderCount()) === before.orders;
    check('3  balance, promo counter and order count unchanged', same);
    const ok = await place(d, { key, promoCode: code });
    const o = ok.data?.order;
    check('3  the same order without coins: accepted at the full price', ok.status === 200 && o?.discount === 1000 && o?.total === o?.subtotal - 1000, `${ok.status} total ${o?.total}`);
    if (ok.data?.orderId) await cancel(ok.data.orderId);
  } finally {
    await api(`/api/promos/${promoId}`, { method: 'DELETE', token: admin }).catch(() => {});
  }

  // 4
  const a = await login(s.A.phone);
  const replay = await place(a, { key: s.A.key, coinsUsed: s.A.used });
  check('4  repeating the old request of A: 200 replayed', replay.status === 200 && replay.data?.replayed === true && replay.data?.orderId === s.A.orderId, replay.status);

  // 5
  const nameOf = async () => (await customerRow(d.phone))?.name;
  const name0 = await nameOf();
  for (const [label, body] of [['coinsDelta', { coinsDelta: 5 }], ['coins', { coins: 5 }], ['name + coinsDelta', { name: 'Changed', coinsDelta: 5 }]]) {
    const r = await patchCustomer(d.id, body);
    check(`5  ${label}: 409 LOYALTY_DISABLED`, r.status === 409 && r.data?.code === 'LOYALTY_DISABLED', r.status);
  }
  check('5  the name did not change', (await nameOf()) === name0);
  const renamed = await patchCustomer(d.id, { name: 'Loyalty D' });
  check('5  name only: 200', renamed.status === 200 && (await nameOf()) === 'Loyalty D', renamed.status);
  check('5  D balance unchanged', (await coinsOf(d)) === s.D.coins);

  // 6
  await setSettings({ cashbackPercent: 77 });
  await setSettings({ maintenanceMode: false });
  check('6  the cashback percent is not changed', Number((await settings()).cashbackPercent) === s.percent, (await settings()).cashbackPercent);

  // 7: A has coins spent, order is "received"
  const full = s.A.coins + s.A.used;
  await cancel(s.A.orderId);
  check('7  A cancel returns the coins', (await coinsOf(a)) === full, await coinsOf(a));
  await cancel(s.A.orderId);
  check('7  repeated cancel does not return them twice', (await coinsOf(a)) === full);
  check('7  A reopen takes them again', (await reopen(s.A.orderId)).status === 200 && (await coinsOf(a)) === s.A.coins, await coinsOf(a));
  await cancel(s.A.orderId);
  check('7  A cancel returns them again', (await coinsOf(a)) === full, await coinsOf(a));

  // 8: B was cancelled with coins
  const b = await login(s.B.phone);
  const bCoins = s.B.coins - s.B.used;
  check('8  B reopen takes the coins', (await reopen(s.B.orderId)).status === 200 && (await coinsOf(b)) === bCoins, await coinsOf(b));
  check('8  B completed: no cashback', (await complete(s.B.orderId, 'cooking')).status === 200 && (await coinsOf(b)) === bCoins, await coinsOf(b));

  // 9: C was delivered and got cashback
  const c = await login(s.C.phone);
  const cBase = s.C.coins - s.C.cashback;
  await cancel(s.C.orderId);
  check('9  C cancel takes the cashback back', (await coinsOf(c)) === cBase, await coinsOf(c));
  await cancel(s.C.orderId);
  check('9  only once', (await coinsOf(c)) === cBase);
  check('9  reopen -> completed pays no new cashback', (await reopen(s.C.orderId)).status === 200 && (await complete(s.C.orderId, 'cooking')).status === 200 && (await coinsOf(c)) === cBase, await coinsOf(c));

  // 10
  check('10 D completed: balance unchanged', (await complete(s.D.orderId)).status === 200 && (await coinsOf(d)) === s.D.coins, await coinsOf(d));

  // 11
  const lib = await import(pathToFileURL(join(here, '..', 'src', 'utils', 'loyalty.ts')).href);
  const story = (titleUz, titleRu, slide) => ({ titleUz, titleRu, slides: [slide] });
  check('11 story s3 (slide text) is hidden', lib.isLoyaltyStory(story('Aksiyalar', 'Акции', { titleUz: '10% Keshbek!', subtitleUz: "Har bir buyurtmada J-Coins to'plang" })));
  check('11 story s5 is hidden', lib.isLoyaltyStory(story('Keshbek', 'Кэшбэк', { titleUz: 'J-Coins Tizimi' })));
  check('11 Russian text is matched', lib.mentionsLoyalty('Кэшбэк 5%') && lib.mentionsLoyalty('Копите J-coins'));
  check('11 an ordinary "Aksiyalar" story stays', !lib.isLoyaltyStory(story('Aksiyalar', 'Акции', { titleUz: 'Chegirma', subtitleUz: 'Bonus taom' })));
  check('11 banner check', lib.isLoyaltyBanner({ badgeUz: 'KESHBEK' }) && !lib.isLoyaltyBanner({ titleUz: 'Kombo' }));
  const note = 'Eshik oldida | J-Coins ishlatildi: -100 so\'m';
  check('11 visibleNote', lib.visibleNote(note, false) === 'Eshik oldida' && lib.visibleNote(note, true) === note && lib.visibleNote("J-Coins ishlatildi: -100 so'm", false) === '');

  // 12
  const tgSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!tgSecret) {
    console.log('SKIP  12 Telegram contact: set TELEGRAM_WEBHOOK_SECRET (the local worker\'s webhook secret) to run it');
  } else {
    const chat = 7_000_000_000 + Math.floor(Math.random() * 900_000_000);
    const phone = randPhone();
    const res = await fetch(`${BASE_URL}/webhook/telegram`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': tgSecret },
      body: JSON.stringify({ update_id: Date.now(), message: { message_id: 1, chat: { id: chat }, from: { id: chat, first_name: 'QA' }, contact: { user_id: chat, phone_number: phone } } }),
    });
    const row = await customerRow(phone);
    check('12 Telegram contact creates a customer with 0', res.status === 200 && row?.coins === 0, `${res.status} coins ${row?.coins}`);
  }

  const after = {};
  for (const [k, cust] of Object.entries({ A: a, B: b, C: c, D: d })) after[k] = await coinsOf(cust);
  writeSeed({ ...s, after });
}

// ------------------------------------------------------------------ on again
async function on() {
  const s = readSeed();
  if (!s?.after) {
    check('the "off" run has written the expected balances: run seed, then off, then on', false);
    return;
  }
  for (const k of ['A', 'B', 'C', 'D']) {
    const cust = await login(s[k].phone);
    check(`${k}: balance kept`, (await coinsOf(cust)) === s.after[k], `${await coinsOf(cust)} want ${s.after[k]}`);
  }
  const percent = Number((await settings()).cashbackPercent);
  check('cashback percent is the same', percent === s.percent, percent);

  const c = await login();
  check('new customer gets 10000', (await coinsOf(c)) === 10000);
  const r = await place(c, { coinsUsed: 1000 });
  check('paying with coins works', r.status === 200 && r.data?.order?.discount === 1000 && (await coinsOf(c)) === 9000, `${r.status} discount ${r.data?.order?.discount}`);
  const paid = 9000 + Math.round(((r.data?.order?.subtotal - 1000) * percent) / 100);
  check('completed: cashback paid', (await complete(r.data?.orderId)).status === 200 && (await coinsOf(c)) === paid, `${await coinsOf(c)} want ${paid}`);
  await setStatus(r.data?.orderId, 'completed');
  check('cashback is paid once', (await coinsOf(c)) === paid);
  const bonus = await patchCustomer(c.id, { coinsDelta: 500 });
  check('admin bonus works', bonus.status === 200 && (await coinsOf(c)) === paid + 500, bonus.status);
}

let shop = null;

async function main() {
  console.log('Target:', BASE_URL, ' mode:', MODE, '\n');
  const enabled = await loyaltyState(BASE_URL);
  if (enabled !== (MODE !== 'off')) {
    console.error(`ERROR: mode "${MODE}" needs a worker with LOYALTY_ENABLED:${MODE !== 'off'}, but this one is ${enabled ? 'on' : 'off'}.`);
    process.exit(2);
  }
  if (!adminCreds.login || !adminCreds.pass) throw new Error('No admin login: set QA_ADMIN_LOGIN / QA_ADMIN_PASS or scripts/local-test-accounts.md');
  const r = await api('/api/auth/staff-login', { method: 'POST', body: adminCreds });
  if (r.status === 429) throw new Error(`Staff login is rate limited (429: ${r.data?.error || ''}). Wait for the limit to expire and run again; this script does not work around it.`);
  admin = r.data?.token;
  if (!admin) throw new Error(`admin login failed (${r.status})`);
  shop = await openShop({ baseUrl: BASE_URL, adminToken: admin });
  try {
    product = ((await api('/api/products')).data || []).find(p => p.inStock !== false && Number(p.price) >= 5000);
    if (!product) throw new Error('No product in stock (5000 or more) in the local database');
    await { seed, off, on }[MODE]();
  } finally {
    await shop.restore();
  }
  console.log(failures ? `\n${failures} check(s) FAILED` : `\nAll loyalty checks passed (${MODE})`);
  process.exit(failures ? 1 : 0);
}

main().catch(async e => {
  console.error('ERROR:', e.message);
  await shop?.restore().catch(() => {});
  process.exit(2);
});
