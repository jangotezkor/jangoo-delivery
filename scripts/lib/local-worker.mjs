// Test helper (LOCAL ONLY): the real worker in miniflare with an in-memory database.
//
//   node scripts/lib/local-worker.mjs --serve      # http://127.0.0.1:8787, Telegram calls are printed
//
// Nothing leaves the machine: every outgoing request goes to `outboundService`. api.telegram.org gets a fake
// answer, any other host gets 599 and is recorded in `tg.leaks`. Tokens are fake; .dev.vars / .env are never read
// and no state is written into the project.

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const QUEUE = 'jangoo-order-events';

export const SECRETS = {
  BOT_TOKEN: 'fake-customer-token',
  STAFF_BOT_TOKEN: 'fake-staff-token',
  TELEGRAM_WEBHOOK_SECRET: 'local-webhook-secret',
  ADMIN_LOGIN: 'qa_admin',
  ADMIN_PASSWORD: 'Local-Admin-2026x',
};

export const ACCOUNTS = {
  admin: { login: SECRETS.ADMIN_LOGIN, pass: SECRETS.ADMIN_PASSWORD },
  restaurant: { login: 'qa_rest', pass: 'Local-Rest-2026x' },
  courier: { login: 'qa_courier', pass: 'Local-Courier-2026x' },
};

/** Splits a .sql file into statements: drops `--` comments and splits on `;`, both outside quotes only. */
export function splitSql(sql) {
  const out = [];
  let cur = '';
  let quote = '';
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    if (quote) {
      cur += c;
      if (c === quote) quote = ''; // a doubled quote simply opens the string again
    } else if (c === "'" || c === '"') {
      quote = c;
      cur += c;
    } else if (c === '-' && sql[i + 1] === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      cur += '\n';
    } else if (c === ';') {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else {
      cur += c;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export async function runSqlFile(db, file) {
  for (const stmt of splitSql(readFileSync(join(ROOT, file), 'utf8'))) {
    try {
      await db.prepare(stmt).run();
    } catch (e) {
      throw new Error(`${file}: ${e.message}\n${stmt.slice(0, 200)}`);
    }
  }
}

/** Fake Telegram: records every outgoing call. */
function fakeTelegram(onCall) {
  const calls = [];
  const leaks = [];
  const failures = [];
  const delays = [];
  let messageId = 1000;
  return {
    calls,
    leaks,
    /** The next `method` call (matching `match`, if given) is answered with this error. */
    failNext(method, status, body = { ok: false, description: 'test failure' }, match = () => true) {
      failures.push({ method, status, body, match });
    },
    /** The next matching `method` call is answered only after `ms`; then `call.answered` becomes true. */
    delayNext(method, ms, match = () => true) {
      delays.push({ method, ms, match });
    },
    /** Resolves with the first recorded call that matches, waiting for background notifications. */
    async waitFor(match, timeoutMs = 5000) {
      const end = Date.now() + timeoutMs;
      for (;;) {
        const hit = calls.find(match);
        if (hit) return hit;
        if (Date.now() > end) return null;
        await new Promise(r => setTimeout(r, 25));
      }
    },
    async handle(request) {
      const url = new URL(request.url);
      if (url.hostname !== 'api.telegram.org') {
        leaks.push(request.url);
        return new Response('blocked', { status: 599 });
      }
      const [, bot = '', method = ''] = url.pathname.split('/');
      const body = await request.json().catch(() => ({}));
      const call = { method, bot: bot === `bot${SECRETS.STAFF_BOT_TOKEN}` ? 'staff' : 'customer', body, status: 200 };
      calls.push(call);
      const d = delays.findIndex(x => x.method === method && x.match(call));
      if (d >= 0) {
        const [{ ms }] = delays.splice(d, 1);
        call.answered = false;
        await new Promise(r => setTimeout(r, ms));
        call.answered = true;
      }
      const i = failures.findIndex(f => f.method === method && f.match(call));
      if (i >= 0) {
        const [f] = failures.splice(i, 1);
        call.status = f.status;
        onCall?.(call);
        return Response.json(f.body, { status: f.status });
      }
      onCall?.(call);
      return Response.json({ ok: true, result: { message_id: ++messageId } });
    },
  };
}

/**
 * Loads the schema and every migration into a fresh database (before the first request, or the
 * ALTERs in the migrations would clash with the Worker's own columns) and starts the worker.
 */
export async function startLocalWorker({ port, host, skipMigrations = [], onTelegramCall, vars = {} } = {}) {
  const bundle = await build({
    entryPoints: [join(ROOT, 'worker', 'index.ts')],
    bundle: true,
    format: 'esm',
    target: 'es2022',
    write: false,
    logLevel: 'silent',
  });
  const script = bundle.outputFiles[0].text;
  const tg = fakeTelegram(onTelegramCall);
  const options = extra =>
    convertV4MiniflareOptions({
      ...(port !== undefined ? { port, host } : {}),
      modules: true,
      script,
      compatibilityDate: '2026-11-23',
      bindings: {
        ...SECRETS,
        WEBAPP_URL: 'http://127.0.0.1:8787',
        ALLOWED_ORIGINS: 'http://localhost:5173',
        PAYMENTS_TEST_MODE: 'false',
        OTP_DEV_MODE: 'true',
        LOYALTY_ENABLED: 'false',
        ...extra,
      },
      d1Databases: ['DB'],
      serviceBindings: { ASSETS: () => new Response('static assets are served by vite', { status: 404 }) },
      outboundService: request => tg.handle(request),
      queueProducers: { ORDER_QUEUE: QUEUE },
      queueConsumers: { [QUEUE]: { maxBatchSize: 10, maxBatchTimeout: 1 } },
    });

  const mf = new Miniflare(options(vars));
  await mf.ready;
  let db = await mf.getD1Database('DB');

  const migrations = readdirSync(join(ROOT, 'migrations')).filter(f => f.endsWith('.sql')).sort();
  const files = [
    'schema.sql',
    'schema_v3.sql',
    'schema_update.sql',
    'schema_v4_support.sql',
    ...migrations.filter(f => !skipMigrations.some(s => f.startsWith(s))).map(f => `migrations/${f}`),
  ];
  for (const f of files) await runSqlFile(db, f);

  const request = (path, init) => mf.dispatchFetch(`http://127.0.0.1:8787${path}`, init);
  await request('/api/health'); // the worker creates its own tables and columns

  // What schema.sql doesn't have: the main branch. Promo codes are off, as on the live shop.
  await db
    .prepare(
      "INSERT OR REPLACE INTO branches (id, name_uz, name_ru, address_uz, address_ru, phone, manager_name, work_hours, is_open, status, rating) VALUES ('b-buv-markaz', 'JanGO Buvayda Markaz', 'JanGO Бувайда Центр', 'Buvayda markazi', 'Центр Бувайды', '+998 (71) 200-88-00', 'QA', '24/7', 1, 'active', 4.9)",
    )
    .run();
  await db.prepare('UPDATE promo_codes SET is_active = 0').run();

  return {
    mf,
    tg,
    get db() {
      return db;
    },
    fetch: request,
    /** Restarts with other vars (e.g. LOYALTY_ENABLED); the data stays. */
    async setVars(next) {
      await mf.setOptions(options(next));
      db = await mf.getD1Database('DB');
    },
    /** Fires the cron trigger (worker scheduled()) and waits for it. */
    runCron: async () => (await mf.getWorker()).scheduled({ cron: '*/5 * * * *' }),
    dispose: () => mf.dispose(),
  };
}

/** Admin (bootstrap login), one restaurant and one courier account, created through the API. */
export async function seedStaff(worker) {
  const call = async (path, body, token) => {
    const res = await worker.fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(`seed ${path}: ${res.status} ${data?.error}`);
    return data;
  };
  const admin = (await call('/api/auth/staff-login', ACCOUNTS.admin)).token;
  await call('/api/staff', { id: 'qa-rest', role: 'restaurant', ...ACCOUNTS.restaurant, name: 'QA Oshxona', phone: '+998900000011', branchId: 'b-buv-markaz' }, admin);
  await call('/api/staff', { id: 'qa-courier', role: 'courier', ...ACCOUNTS.courier, name: 'QA Kuryer', phone: '+998900000012' }, admin);
  return { admin };
}

// ------------------------------------------------------------------ serve mode
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (!process.argv.includes('--serve')) {
    console.error('Usage: node scripts/lib/local-worker.mjs --serve');
    process.exit(2);
  }
  const worker = await startLocalWorker({
    port: 8787,
    host: '127.0.0.1',
    onTelegramCall: c => console.log(`[telegram:${c.bot}] ${c.method} ${c.status} ${JSON.stringify(c.body)}`),
  });
  await seedStaff(worker);
  await worker.db.prepare('DELETE FROM rate_limits').run();
  console.log('\nLocal worker: http://127.0.0.1:8787 (in-memory data, fake Telegram)');
  console.log(`QA_ADMIN_LOGIN=${ACCOUNTS.admin.login} QA_ADMIN_PASS=${ACCOUNTS.admin.pass}`);
  console.log(`QA_REST_LOGIN=${ACCOUNTS.restaurant.login} QA_REST_PASS=${ACCOUNTS.restaurant.pass}`);
  console.log(`QA_COURIER_LOGIN=${ACCOUNTS.courier.login} QA_COURIER_PASS=${ACCOUNTS.courier.pass}`);
  console.log(`TELEGRAM_WEBHOOK_SECRET=${SECRETS.TELEGRAM_WEBHOOK_SECRET}`);
  process.on('SIGINT', () => worker.dispose().finally(() => process.exit(0)));
}
