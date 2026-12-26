// =========================================================================
// SECURITY PRIMITIVES: password hashing, sessions, rate limiting, helpers
// =========================================================================

export type Role = 'admin' | 'restaurant' | 'courier' | 'customer';

export interface Session {
  kind: 'staff' | 'user';
  subjectId: string;
  role: Role;
  branchId: string | null;
  name: string;
  phone: string | null;
  expiresAt: number;
}

const encoder = new TextEncoder();

// ---------------------------------------------------------------- encoding

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export function randomToken(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return toBase64Url(arr);
}

/** Uniformly random numeric code (no modulo bias). */
export function randomDigits(length: number): string {
  let out = '';
  const buf = new Uint32Array(1);
  while (out.length < length) {
    crypto.getRandomValues(buf);
    const v = buf[0];
    if (v >= 4_000_000_000) continue; // reject to avoid modulo bias
    out += String(v % 10);
  }
  return out;
}

export async function sha256Hex(input: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(input)));
}

export async function md5Hex(input: string): Promise<string> {
  // MD5 is supported by the Workers runtime (needed for the Click.uz protocol only).
  return toHex(await crypto.subtle.digest('MD5', encoder.encode(input)));
}

/** Constant-time string comparison (compares SHA-256 digests of both sides). */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ]);
  const va = new Uint8Array(ha);
  const vb = new Uint8Array(hb);
  let diff = a.length === b.length ? 0 : 1;
  for (let i = 0; i < va.length; i++) diff |= va[i] ^ vb[i];
  return diff === 0;
}

/**
 * Validates Telegram WebApp initData (https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app).
 * Returns the Telegram user id when the signature is valid and auth_date is younger than 24h.
 */
export async function verifyTelegramInitData(initData: unknown, botToken: string | undefined): Promise<number | null> {
  if (typeof initData !== 'string' || !initData || initData.length > 4096 || !botToken) return null;
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return null;
    params.delete('hash');
    const dataCheckString = [...params.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');
    const hmac = async (key: ArrayBuffer, msg: string): Promise<ArrayBuffer> => {
      const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      return crypto.subtle.sign('HMAC', k, encoder.encode(msg));
    };
    const secretKey = await hmac(encoder.encode('WebAppData').buffer as ArrayBuffer, botToken);
    const expected = toHex(await hmac(secretKey, dataCheckString));
    if (!(await safeEqual(expected, hash.toLowerCase()))) return null;
    const authDate = Number(params.get('auth_date'));
    if (!Number.isFinite(authDate) || Date.now() / 1000 - authDate > 24 * 60 * 60) return null;
    const user = JSON.parse(params.get('user') || 'null');
    const id = Number(user?.id);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- passwords

const PBKDF2_ITERATIONS = 100_000; // Workers runtime maximum for PBKDF2
const HASH_PREFIX = 'pbkdf2_sha256';

/**
 * Passwords that were published in the public repository / JS bundle.
 * Legacy plaintext rows that still hold one of these are refused so that an
 * admin is forced to set a new password.
 */
const LEAKED_PASSWORDS = new Set([
  'Jangojony03',
  'jangoo123',
  'buvayda123',
  'jaloyir123',
  'bachqir123',
  'qum123',
  'kuryer123',
  'Tezkor#704',
]);

export const MIN_PASSWORD_LENGTH = 10;

export function isPasswordHash(stored: string | null | undefined): boolean {
  return typeof stored === 'string' && stored.startsWith(`${HASH_PREFIX}$`);
}

async function pbkdf2(plain: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(plain), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(plain: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const hash = await pbkdf2(plain, salt, PBKDF2_ITERATIONS);
  return `${HASH_PREFIX}$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(hash)}`;
}

/**
 * Verifies a password. Returns needsRehash=true when the stored value is a
 * legacy plaintext password that should be upgraded to a hash.
 */
export async function verifyPassword(
  plain: string,
  stored: string | null | undefined,
): Promise<{ ok: boolean; needsRehash: boolean }> {
  if (!plain || !stored) return { ok: false, needsRehash: false };

  if (isPasswordHash(stored)) {
    const parts = stored.split('$');
    if (parts.length !== 4) return { ok: false, needsRehash: false };
    const iterations = Number(parts[1]);
    if (!Number.isFinite(iterations) || iterations < 1) return { ok: false, needsRehash: false };
    const salt = fromBase64Url(parts[2]);
    const expected = parts[3];
    const actual = toBase64Url(await pbkdf2(plain, salt, iterations));
    const ok = await safeEqual(actual, expected);
    return { ok, needsRehash: ok && iterations !== PBKDF2_ITERATIONS };
  }

  // Legacy plaintext row: accept once and upgrade, unless the password is public or disabled.
  if (LEAKED_PASSWORDS.has(stored) || stored.startsWith(DISABLED_PREFIX)) return { ok: false, needsRehash: false };
  const ok = await safeEqual(plain, stored);
  return { ok, needsRehash: ok };
}

export function validateNewPassword(pass: unknown): string | null {
  if (typeof pass !== 'string') return "Parol kiritilmadi";
  if (pass.length < MIN_PASSWORD_LENGTH) return `Parol kamida ${MIN_PASSWORD_LENGTH} belgidan iborat bo'lishi kerak`;
  if (pass.length > 128) return "Parol juda uzun";
  if (LEAKED_PASSWORDS.has(pass)) return "Bu parol ochiq e'lon qilingan, boshqasini tanlang";
  if (!/[A-Za-z]/.test(pass) || !/\d/.test(pass)) return "Parolda harf va raqam bo'lishi kerak";
  return null;
}

/** Marker for accounts whose old password was public: they can't log in until an admin sets a new one. */
const DISABLED_PREFIX = 'disabled$';

let legacyUpgradeDone = false;

/**
 * Hashes staff passwords that are still stored as plain text (a few rows per
 * request to stay inside the CPU limit). Passwords that were published are
 * replaced with an unusable marker, so the admin must set a new one.
 */
export async function upgradeLegacyPasswords(db: D1Database): Promise<void> {
  if (legacyUpgradeDone) return;
  const { results } = await db
    .prepare("SELECT id, pass FROM staff_accounts WHERE pass NOT LIKE 'pbkdf2_sha256$%' AND pass NOT LIKE 'disabled$%' LIMIT 3")
    .all<{ id: string; pass: string }>();
  if (!results || results.length === 0) {
    legacyUpgradeDone = true;
    return;
  }
  for (const r of results) {
    const plain = String(r.pass ?? '');
    const next = !plain || LEAKED_PASSWORDS.has(plain) ? `${DISABLED_PREFIX}${randomToken(24)}` : await hashPassword(plain);
    await db.prepare('UPDATE staff_accounts SET pass = ? WHERE id = ? AND pass = ?').bind(next, r.id, r.pass).run();
  }
}

// ---------------------------------------------------------------- schema

let schemaReady = false;

/** Creates the security tables if they don't exist yet (idempotent, once per isolate). */
export async function ensureSecuritySchema(db: D1Database): Promise<void> {
  if (schemaReady) return;
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS auth_sessions (
        token_hash TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        subject_id TEXT NOT NULL,
        role TEXT NOT NULL,
        branch_id TEXT,
        name TEXT,
        phone TEXT,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      )`,
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_auth_sessions_subject ON auth_sessions(subject_id)'),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS rate_limits (
        key TEXT PRIMARY KEY,
        count INTEGER NOT NULL,
        window_start INTEGER NOT NULL
      )`,
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS staff_bot_links (
        chat_id INTEGER PRIMARY KEY,
        staff_id TEXT NOT NULL,
        role TEXT NOT NULL,
        branch_id TEXT,
        linked_at INTEGER NOT NULL
      )`,
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS payme_transactions (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        amount INTEGER NOT NULL,
        state INTEGER NOT NULL,
        create_time INTEGER NOT NULL,
        perform_time INTEGER DEFAULT 0,
        cancel_time INTEGER DEFAULT 0,
        reason INTEGER
      )`,
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS courier_locations (
        courier_id TEXT PRIMARY KEY,
        name TEXT,
        phone TEXT,
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        speed REAL,
        accuracy REAL,
        status TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS blocked_customers (
        phone TEXT PRIMARY KEY,
        user_id TEXT,
        telegram_id INTEGER,
        blocked_at INTEGER NOT NULL,
        blocked_by TEXT
      )`,
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_blocked_customers_user ON blocked_customers(user_id)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_blocked_customers_tg ON blocked_customers(telegram_id)'),
  ]);
  schemaReady = true;
}

// ---------------------------------------------------------------- sessions

const STAFF_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const USER_SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days (sliding)

export async function createSession(
  db: D1Database,
  s: Omit<Session, 'expiresAt'>,
): Promise<{ token: string; expiresAt: number }> {
  const prefix = s.kind === 'staff' ? 'stf_' : 'usr_';
  const token = prefix + randomToken(32);
  const now = Date.now();
  const expiresAt = now + (s.kind === 'staff' ? STAFF_SESSION_TTL_MS : USER_SESSION_TTL_MS);
  await db
    .prepare(
      'INSERT INTO auth_sessions (token_hash, kind, subject_id, role, branch_id, name, phone, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(await sha256Hex(token), s.kind, s.subjectId, s.role, s.branchId, s.name, s.phone, expiresAt, now)
    .run();
  // Opportunistic cleanup of expired sessions
  await db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').bind(now).run();
  return { token, expiresAt };
}

export function bearerToken(request: Request): string | null {
  const h = request.headers.get('Authorization') || '';
  const m = /^Bearer\s+(\S{20,200})$/i.exec(h.trim());
  return m ? m[1] : null;
}

export async function getSession(db: D1Database, request: Request): Promise<Session | null> {
  const token = bearerToken(request);
  if (!token) return null;
  const row = await db
    .prepare(
      'SELECT kind, subject_id, role, branch_id, name, phone, expires_at FROM auth_sessions WHERE token_hash = ?',
    )
    .bind(await sha256Hex(token))
    .first<any>();
  if (!row || Number(row.expires_at) < Date.now()) return null;
  let expiresAt = Number(row.expires_at);
  // Sliding refresh: active customers stay signed in
  if (row.kind === 'user' && expiresAt - Date.now() < 15 * 24 * 60 * 60 * 1000) {
    const renewed = Date.now() + USER_SESSION_TTL_MS;
    try {
      await db.prepare('UPDATE auth_sessions SET expires_at = ? WHERE token_hash = ?').bind(renewed, await sha256Hex(token)).run();
      expiresAt = renewed;
    } catch {
      // keep the old expiry if the refresh fails
    }
  }
  return {
    kind: row.kind,
    subjectId: String(row.subject_id),
    role: row.role,
    branchId: row.branch_id ?? null,
    name: row.name || '',
    phone: row.phone ?? null,
    expiresAt,
  };
}

export async function deleteSession(db: D1Database, request: Request): Promise<void> {
  const token = bearerToken(request);
  if (!token) return;
  await db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').bind(await sha256Hex(token)).run();
}

export async function deleteSessionsForSubject(db: D1Database, subjectId: string): Promise<void> {
  await db.prepare('DELETE FROM auth_sessions WHERE subject_id = ?').bind(subjectId).run();
}

// ---------------------------------------------------------------- rate limiting

/** Per-IP cap per 10 minutes. Mobile operators in Uzbekistan put many subscribers behind one shared IP (CGNAT), so this is only a flood guard; real limits are per phone/account. */
export const IP_FLOOD_LIMIT = 1000;

/**
 * Fixed-window rate limiter backed by D1 (shared by all isolates).
 * Returns true when the request is allowed.
 */
export async function rateLimit(db: D1Database, key: string, limit: number, windowMs: number): Promise<boolean> {
  const now = Date.now();
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN rate_limits.window_start < ? THEN 1 ELSE rate_limits.count + 1 END,
         window_start = CASE WHEN rate_limits.window_start < ? THEN ? ELSE rate_limits.window_start END
       RETURNING count`,
    )
    .bind(key, now, now - windowMs, now - windowMs, now)
    .first<{ count: number }>();
  return !row || Number(row.count) <= limit;
}

/** True when `key` already reached `limit` hits inside the current window (does not count a hit). */
export async function isRateLimited(db: D1Database, key: string, limit: number, windowMs: number): Promise<boolean> {
  const row = await db
    .prepare('SELECT count FROM rate_limits WHERE key = ? AND window_start >= ?')
    .bind(key, Date.now() - windowMs)
    .first<{ count: number }>();
  return Boolean(row && Number(row.count) >= limit);
}

export function clientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip') || 'unknown';
}

// ---------------------------------------------------------------- misc helpers

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function normalizePhone(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  return digits ? `+${digits}` : '';
}

export function str(value: unknown, max: number, fallback = ''): string {
  if (value === undefined || value === null) return fallback;
  return String(value).trim().slice(0, max);
}
