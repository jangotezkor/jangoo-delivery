// =========================================================================
// JanGO DELIVERY — Cloudflare Worker (API + Telegram bots + static SPA)
// =========================================================================

import { getBranchState } from '../src/utils/branchHours';
import { HttpError, STAFF_ROLES, formatSum, json, num, readJson, requireRole, requireSession } from './http';
import { handlePaymentRoutes } from './payments';
import {
  type Role,
  type Session,
  IP_FLOOD_LIMIT,
  clientIp,
  createSession,
  deleteSession,
  deleteSessionsForSubject,
  ensureSecuritySchema,
  escapeHtml,
  getSession,
  hashPassword,
  isPasswordHash,
  isRateLimited,
  normalizePhone,
  randomDigits,
  randomToken,
  rateLimit,
  safeEqual,
  sha256Hex,
  str,
  upgradeLegacyPasswords,
  validateNewPassword,
  verifyPassword,
  verifyTelegramInitData,
} from './security';
import { CUSTOMER_VISIBLE_SQL, ORDER_STATUSES, applyOrderTransition, customerStatusText, ensureOrderColumns, performStaffTransition, recordStatusEvent } from './orderStatus';
import { WELCOME_COINS, isLoyaltyEnabled, welcomeCoins } from './loyalty';
import {
  type TelegramJob,
  deliverTelegram,
  handleStaffTelegramWebhook,
  handleTelegramWebhook,
  notifyAdminsAboutOrder,
  notifyCouriersOrderReady,
  notifyCustomer,
  notifyDeliveryCodeEvent,
  notifyLateDeliveries,
  notifyOrderStatus,
  notifyStaffBotNewOrder,
  notifyStaffOrderCancelled,
  runTelegramJob,
  webappUrlOf,
} from './telegram';
import {
  COURIER_RATEABLE_SQL,
  RATING_COMMENT_MAX,
  adminRatings,
  canRateCourier,
  getRating,
  loadRatingOrder,
  ownsOrder,
  saveRating,
} from './ratings';
import { CAN_REPORT_SQL, DELIVERY_CODE_MAX_TRIES, claimNotReceived, type ClaimNotReceivedResult } from './delivery';

export interface OrderEvent {
  type: string;
  orderId: string;
  total: number;
  branchId: string;
  createdAt: number;
}

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  ORDER_QUEUE?: Queue<OrderEvent | TelegramJob>;
  WEBAPP_URL?: string;
  /** Comma-separated extra origins allowed for CORS (e.g. http://localhost:5173 for local dev). */
  ALLOWED_ORIGINS?: string;

  // ---- Secrets (set with `npx wrangler secret put NAME`) ----
  BOT_TOKEN?: string;
  STAFF_BOT_TOKEN?: string;
  /** Random string passed to setWebhook(secret_token=...) for both bots. */
  TELEGRAM_WEBHOOK_SECRET?: string;
  /** One-time bootstrap credentials for the first admin login. */
  ADMIN_LOGIN?: string;
  ADMIN_PASSWORD?: string;
  CLICK_SERVICE_ID?: string;
  CLICK_MERCHANT_ID?: string;
  CLICK_SECRET_KEY?: string;
  PAYME_MERCHANT_ID?: string;
  PAYME_KEY?: string;

  // ---- Feature flags (never enable in production) ----
  /** "true" enables the simulated card / GPay / direct payment endpoints. */
  PAYMENTS_TEST_MODE?: string;
  /** "true" returns the OTP code in the API response (local development only). */
  OTP_DEV_MODE?: string;
  /** "true" turns cashback / J-Coins on (see docs/LOYALTY.md). */
  LOYALTY_ENABLED?: string;
}

const PAYMENT_METHODS = ['gpay', 'click', 'payme', 'paynet', 'card', 'cash'];
const NEW_ORDER_ID_RE = /^JG-[A-Z0-9]{8,24}$/;
const ANY_ORDER_ID_RE = /^[A-Za-z0-9_-]{3,40}$/;
const ID_RE = /^[A-Za-z0-9_.:-]{1,80}$/;
const OTP_LENGTH = 6;
const OTP_RE = /^\d{6}$/;
const OTP_MAX_FAILS_PER_DAY = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

// Branch GPS coordinates (auto-dispatch fallback)
const BRANCH_COORDS: Record<string, { lat: number; lng: number }> = {
  'b-buv-markaz': { lat: 40.5847, lng: 71.0425 },
  'b-jaloyir': { lat: 40.562, lng: 71.018 },
  'b-bachqir': { lat: 40.612, lng: 71.065 },
  'b-qum': { lat: 40.54, lng: 70.99 },
};

// Short-lived per-isolate caches for public catalog data
let cachedAppSettings: { data: any; expiresAt: number } | null = null;
let cachedCategories: { data: any[]; expiresAt: number } | null = null;
let cachedBranches: { data: any[]; expiresAt: number } | null = null;

const PUBLIC_CACHEABLE = new Set([
  '/api/products',
  '/api/categories',
  '/api/banners',
  '/api/stories',
  '/api/settings',
  '/api/branches',
]);

// =========================================================================
// ENTRY POINT
// =========================================================================

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env, url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    // Telegram webhooks (authenticated with the secret_token header)
    if (url.pathname === '/webhook/telegram' && request.method === 'POST') {
      await ensureSecuritySchema(env.DB);
      await ensureOrderColumns(env.DB);
      return handleTelegramWebhook(request, env);
    }
    if (url.pathname === '/webhook/staff-bot' && request.method === 'POST') {
      await ensureSecuritySchema(env.DB);
      await ensureOrderColumns(env.DB);
      return handleStaffTelegramWebhook(request, env);
    }

    if (url.pathname.startsWith('/api/')) {
      let response: Response;
      try {
        await ensureSecuritySchema(env.DB);
        await ensureOrderColumns(env.DB);
        const session = await getSession(env.DB, request);
        response = await handleApi(request, env, url, session, ctx);
      } catch (err) {
        if (err instanceof HttpError) {
          response = json({ ...(err.extra || {}), error: err.message, ...(err.code ? { code: err.code } : {}) }, err.status);
        } else {
          // Never leak internal error details to clients
          console.error('API error:', url.pathname, err);
          response = json({ error: 'Serverda ichki xatolik yuz berdi' }, 500);
        }
      }

      const headers = new Headers(response.headers);
      Object.entries(cors).forEach(([k, v]) => headers.set(k, v));
      applySecurityHeaders(headers);
      if (request.method === 'GET' && response.status === 200 && PUBLIC_CACHEABLE.has(url.pathname) && !request.headers.has('Authorization')) {
        headers.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
      } else if (!headers.has('Cache-Control')) {
        headers.set('Cache-Control', 'no-store');
      }
      return new Response(response.status === 304 ? null : response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    // Static Single Page Application assets
    const asset = await env.ASSETS.fetch(request);
    const headers = new Headers(asset.headers);
    applySecurityHeaders(headers);
    return new Response(asset.body, { status: asset.status, statusText: asset.statusText, headers });
  },

  // Cron (wrangler.jsonc): tells the admins and the courier about deliveries that take too long
  async scheduled(_event: unknown, env: Env): Promise<void> {
    try {
      await ensureSecuritySchema(env.DB);
      await ensureOrderColumns(env.DB);
      const settings = await loadSettings(env.DB, true);
      await notifyLateDeliveries(env, Number(settings.estimatedDeliveryMinutes) || 30);
    } catch (err) {
      console.error('Scheduled job failed:', err);
    }
  },

  // Cloudflare Queues consumer: async audit logging of order events
  async queue(batch: MessageBatch<OrderEvent | TelegramJob>, env: Env): Promise<void> {
    for (const msg of batch.messages) {
      try {
        // Telegram messages that hit flood control (429) on the request path
        if (msg.body?.type === 'TG_SEND') {
          const { retryAfterS } = await runTelegramJob(env, msg.body as TelegramJob);
          if (retryAfterS && msg.attempts < 6) msg.retry({ delaySeconds: retryAfterS });
          else msg.ack();
          continue;
        }
        const payload = msg.body as OrderEvent;
        if (payload?.orderId) {
          await env.DB.prepare(
            'INSERT INTO audit_logs (id, timestamp, role, actor_name, action, details, level, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          )
            .bind(
              `queue_${msg.id}`,
              new Date().toISOString(),
              'system',
              'Cloudflare Queues Worker',
              payload.type || 'ORDER_QUEUE_DISPATCH',
              JSON.stringify({ orderId: payload.orderId, total: payload.total, branchId: payload.branchId }),
              'info',
              Date.now(),
            )
            .run();
        }
        msg.ack();
      } catch (err) {
        console.error('Queue message failed:', err);
        msg.retry();
      }
    }
  },
};

function corsHeaders(request: Request, env: Env, url: URL): Record<string, string> {
  const origin = request.headers.get('Origin');
  const allowed = new Set<string>([url.origin]);
  try {
    allowed.add(new URL(webappUrlOf(env)).origin);
  } catch {}
  for (const o of (env.ALLOWED_ORIGINS || '').split(',')) if (o.trim()) allowed.add(o.trim());
  if (!origin || !allowed.has(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, Idempotency-Key, X-Idempotency-Key, If-None-Match, X-Orders-Version',
    'Access-Control-Expose-Headers': 'ETag, X-Orders-Version',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}

function applySecurityHeaders(h: Headers) {
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  h.set('Permissions-Policy', 'camera=(), microphone=(), payment=(), geolocation=(self)');
  h.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  // Mini Apps are embedded by Telegram Web, so framing is limited to Telegram instead of denied.
  h.set('Content-Security-Policy', "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org; base-uri 'self'; object-src 'none'");
}

// =========================================================================
// API ROUTER
// =========================================================================

async function handleApi(request: Request, env: Env, url: URL, session: Session | null, ctx: ExecutionContext): Promise<Response> {
  const path = url.pathname;
  const method = request.method;
  const db = env.DB;
  const isAdmin = session?.role === 'admin';

  if (path === '/api/health') {
    return json({ status: 'ok', service: 'JanGO Delivery', timestamp: new Date().toISOString() });
  }

  // The old SSE endpoint never streamed anything; 204 tells EventSource to stop reconnecting.
  if (path === '/api/realtime/stream') {
    return new Response(null, { status: 204 });
  }

  // ===================================================================
  // 1. AUTHENTICATION
  // ===================================================================

  // Send login code. The code is delivered ONLY to the Telegram account that
  // shared this phone number with the bot (verified by Telegram).
  if (path === '/api/auth/send-otp' && method === 'POST') {
    const ip = clientIp(request);
    if (!(await rateLimit(db, `otp-ip:${ip}`, IP_FLOOD_LIMIT, 10 * 60_000))) {
      throw new HttpError(429, "Juda ko'p so'rov yuborildi. Iltimos, 10 daqiqadan keyin urinib ko'ring.");
    }
    const body = await readJson(request, 10_000);
    const phone = normalizePhone(body.phone);
    if (!/^\+998\d{9}$/.test(phone)) {
      throw new HttpError(400, "Telefon raqami noto'g'ri! Masalan: +998901234567");
    }
    if (await isRateLimited(db, `otp-fail:${phone}`, OTP_MAX_FAILS_PER_DAY, DAY_MS)) {
      throw new HttpError(429, "Bu raqam uchun juda ko'p noto'g'ri kod kiritildi. 24 soatdan keyin urinib ko'ring.");
    }
    if (!(await rateLimit(db, `otp-phone:${phone}`, 3, 10 * 60_000))) {
      throw new HttpError(429, "Bu raqamga juda ko'p kod so'raldi. 10 daqiqadan keyin urinib ko'ring.");
    }

    const devMode = env.OTP_DEV_MODE === 'true';
    const dbUser = await db.prepare('SELECT telegram_id FROM users WHERE phone = ?').bind(phone).first<any>();
    const telegramId = dbUser?.telegram_id ? Number(dbUser.telegram_id) : null;
    if (!telegramId && !devMode) {
      throw new HttpError(
        400,
        "Bu raqam Telegram botga ulanmagan. Botda /start bosib, \"📱 Telefon raqamni ulashish\" tugmasi orqali raqamingizni yuboring, so'ng qayta urinib ko'ring.",
      );
    }

    const code = randomDigits(OTP_LENGTH);
    await db
      .prepare('INSERT OR REPLACE INTO otp_codes (phone, code, expires_at, attempts) VALUES (?, ?, ?, 0)')
      .bind(phone, await sha256Hex(`${phone}:${code}`), Date.now() + 5 * 60_000)
      .run();

    let sentViaTelegram = false;
    if (telegramId && env.BOT_TOKEN) {
      const result = await deliverTelegram(
        env,
        'customer',
        telegramId,
        `🔐 <b>JanGO Tezkor tasdiqlash kodi</b>\n\nKodingiz: <code>${code}</code>\n\nKod 5 daqiqa amal qiladi. Uni hech kimga bermang!\nKuryerga ham aytmang: unga faqat 4 xonali yetkazish kodi aytiladi.`,
        null,
        { maxWaitS: 3 },
      );
      // 'queued' counts as sent: the code arrives a few seconds later and stays valid for 5 minutes
      sentViaTelegram = result !== 'failed';
    }
    if (!sentViaTelegram && !devMode) {
      throw new HttpError(502, "Kodni Telegram orqali yuborib bo'lmadi. Keyinroq urinib ko'ring.");
    }

    return json({
      success: true,
      message: sentViaTelegram ? 'Tasdiqlash kodi Telegram botingizga yuborildi 📩' : 'Tasdiqlash kodi yaratildi (dev rejim)',
      sentViaTelegram,
      ...(devMode ? { demoCode: code } : {}),
    });
  }

  if (path === '/api/auth/verify-otp' && method === 'POST') {
    if (!(await rateLimit(db, `otpv-ip:${clientIp(request)}`, IP_FLOOD_LIMIT, 10 * 60_000))) {
      throw new HttpError(429, "Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring.");
    }
    const body = await readJson(request, 10_000);
    const phone = normalizePhone(body.phone);
    const code = String(body.code || '').trim();
    const name = str(body.name, 50);

    const failKey = `otp-fail:${phone}`;
    const dailyLimit = () => new HttpError(429, "Bu raqam uchun juda ko'p noto'g'ri kod kiritildi. 24 soatdan keyin urinib ko'ring.");
    const expired = () => new HttpError(400, "Kod muddati tugagan yoki topilmadi. Yangi kod so'rang.");
    const giveBackSlot = () =>
      db.batch([
        db.prepare('UPDATE rate_limits SET count = count - 1 WHERE key = ? AND count > 0').bind(failKey),
        db.prepare('DELETE FROM rate_limits WHERE key = ? AND count <= 0').bind(failKey),
      ]);
    // The code row stays: a parallel request may be holding the last slot with the correct code
    if (await isRateLimited(db, failKey, OTP_MAX_FAILS_PER_DAY, DAY_MS)) throw dailyLimit();
    // The attempt is taken BEFORE comparing, so parallel requests can't get more than 5 guesses per code
    const record = await db
      .prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE phone = ? AND attempts < 5 AND expires_at >= ? RETURNING code')
      .bind(phone, Date.now())
      .first<{ code: string }>();
    if (!record) {
      const stale = await db.prepare('SELECT expires_at FROM otp_codes WHERE phone = ?').bind(phone).first<any>();
      if (!stale || Date.now() > Number(stale.expires_at)) throw expired();
      // The row stays (it is already spent): deleting it would break a parallel request that holds a valid attempt
      throw new HttpError(429, "Juda ko'p noto'g'ri urinish. Yangi kod so'rang.");
    }
    // Per-phone daily cap (rotating IP addresses doesn't help): also taken before comparing, given back on success
    if (!(await rateLimit(db, failKey, OTP_MAX_FAILS_PER_DAY, DAY_MS))) {
      await giveBackSlot(); // nothing was compared
      throw dailyLimit();
    }
    const valid = OTP_RE.test(code) && (await safeEqual(await sha256Hex(`${phone}:${code}`), String(record.code)));
    if (!valid) throw new HttpError(400, "Kiritilgan kod noto'g'ri!");
    await giveBackSlot();
    // One code opens one session: only the request that removes it goes on
    const consumed = await db.prepare('DELETE FROM otp_codes WHERE phone = ? AND code = ?').bind(phone, record.code).run();
    if (!consumed.meta?.changes) throw expired();

    let user = await db.prepare('SELECT id, phone, name, coins FROM users WHERE phone = ?').bind(phone).first<any>();
    let isNew = false;
    if (user) {
      if (name) await db.prepare('UPDATE users SET name = ? WHERE id = ?').bind(name, user.id).run();
    } else {
      isNew = true;
      user = { id: `u_${randomToken(9)}`, phone, name: name || 'Mijoz', coins: welcomeCoins(env) };
      await db
        .prepare('INSERT INTO users (id, phone, name, telegram_id, coins, token, created_at) VALUES (?, ?, ?, NULL, ?, ?, ?)')
        .bind(user.id, phone, user.name, user.coins, `unused_${randomToken(24)}`, Date.now())
        .run();
    }

    // Link the Telegram account to this customer so the Mini App can sign in silently next time.
    // Never let this break the OTP login.
    try {
      const tgId = await verifyTelegramInitData(body.initData, env.BOT_TOKEN);
      if (tgId) {
        const linked = await db
          .prepare('UPDATE users SET telegram_id = ? WHERE id = ? AND telegram_id IS NULL AND NOT EXISTS (SELECT 1 FROM users WHERE telegram_id = ?)')
          .bind(tgId, user.id, tgId)
          .run();
        if (linked.meta?.changes) {
          // A Telegram account that belongs to a blocked customer blocks this number as well
          const tgBlocked = await db.prepare('SELECT 1 AS ok FROM blocked_customers WHERE telegram_id = ? LIMIT 1').bind(tgId).first();
          if (tgBlocked) {
            await db
              .prepare("INSERT OR IGNORE INTO blocked_customers (phone, user_id, telegram_id, blocked_at, blocked_by) VALUES (?, ?, ?, ?, 'telegram')")
              .bind(user.phone || phone, user.id, tgId, Date.now())
              .run();
          }
          // A blocked number remembers the Telegram account that logged in (never replaces a stored one)
          await db.prepare('UPDATE blocked_customers SET telegram_id = ? WHERE telegram_id IS NULL AND (phone = ? OR user_id = ?)').bind(tgId, user.phone || phone, user.id).run();
        }
      }
    } catch (e) {
      console.error('Telegram link / block sync failed:', e);
    }

    const { token } = await createSession(db, {
      kind: 'user',
      subjectId: user.id,
      role: 'customer',
      branchId: null,
      name: name || user.name,
      phone,
    });
    return json({
      success: true,
      user: { id: user.id, phone, name: name || user.name, coins: Number(user.coins) || 0, token, ...(isNew ? { isNew } : {}) },
    });
  }

  // Silent sign-in for Telegram Mini App users whose Telegram account is already linked to a customer.
  if (path === '/api/auth/telegram' && method === 'POST') {
    if (!(await rateLimit(db, `tgauth-ip:${clientIp(request)}`, IP_FLOOD_LIMIT, 10 * 60_000))) {
      throw new HttpError(429, "Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring.");
    }
    const body = await readJson(request, 10_000);
    const tgId = await verifyTelegramInitData(body.initData, env.BOT_TOKEN);
    if (!tgId) return json({ success: false }, 401);
    const user = await db.prepare('SELECT id, phone, name, coins FROM users WHERE telegram_id = ?').bind(tgId).first<any>();
    if (!user) return json({ success: false }, 404);
    const { token } = await createSession(db, {
      kind: 'user',
      subjectId: user.id,
      role: 'customer',
      branchId: null,
      name: user.name,
      phone: user.phone,
    });
    return json({
      success: true,
      user: { id: user.id, phone: user.phone, name: user.name, coins: Number(user.coins) || 0, token },
    });
  }

  if (path === '/api/auth/me' && method === 'GET') {
    const s = requireSession(session);
    if (s.kind !== 'user') throw new HttpError(401, "Avtorizatsiyadan o'tilmagan");
    const user = await db
      .prepare('SELECT id, phone, name, coins, created_at as createdAt FROM users WHERE id = ?')
      .bind(s.subjectId)
      .first();
    if (!user) throw new HttpError(401, 'Foydalanuvchi topilmadi');
    const isBlocked = await isCustomerBlocked(db, String((user as any).phone || ''), String((user as any).id));
    return json({ success: true, user: { ...user, isBlocked } });
  }

  if (path === '/api/auth/session' && method === 'GET') {
    const s = requireSession(session);
    return json({ success: true, kind: s.kind, role: s.role, name: s.name, branchId: s.branchId, expiresAt: s.expiresAt });
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    // A courier who logs out must not stay "available" for dispatch (best effort, never blocks the logout)
    if (session?.role === 'courier') {
      try {
        await db.prepare("UPDATE courier_locations SET status = 'offline' WHERE courier_id = ?").bind(session.subjectId).run();
      } catch {
        /* table missing: nothing to update */
      }
    }
    await deleteSession(db, request);
    return json({ success: true });
  }

  // Unified staff/admin login. Role comes from the database, never from the client.
  if ((path === '/api/auth/staff-login' || path === '/api/auth/admin-login' || path === '/api/admin/login') && method === 'POST') {
    const ip = clientIp(request);
    const body = await readJson(request, 10_000);
    const login = str(body.login, 64).toLowerCase();
    const pass = String(body.pass ?? '').slice(0, 128);
    const adminOnly = path !== '/api/auth/staff-login';

    if (!(await rateLimit(db, `login-ip:${ip}`, 20, 15 * 60_000)) || !(await rateLimit(db, `login:${login}`, 8, 15 * 60_000))) {
      throw new HttpError(429, "Juda ko'p urinish. 15 daqiqadan keyin qayta urinib ko'ring.");
    }
    if (!login || !pass) throw new HttpError(400, 'Login va parol kiritilishi shart');
    await upgradeLegacyPasswords(db);

    let staff = await db
      .prepare(
        'SELECT id, role, login, pass, name, phone, branch_id as branchId, branch_name as branchName, is_active as isActive FROM staff_accounts WHERE LOWER(TRIM(login)) = ?',
      )
      .bind(login)
      .first<any>();

    let authenticated = false;
    if (staff) {
      const v = await verifyPassword(pass, staff.pass);
      authenticated = v.ok;
      if (v.ok && v.needsRehash) {
        await db.prepare('UPDATE staff_accounts SET pass = ? WHERE id = ?').bind(await hashPassword(pass), staff.id).run();
      }
    }

    // Bootstrap admin from Cloudflare secrets (ADMIN_LOGIN / ADMIN_PASSWORD) ONLY while no admin has a
    // real (hashed) password. Once an admin exists, the secret stops working.
    if (!authenticated && env.ADMIN_PASSWORD && login === (env.ADMIN_LOGIN || 'Jangoenter').toLowerCase()) {
      const usableAdmin = await db
        .prepare("SELECT id FROM staff_accounts WHERE role = 'admin' AND is_active = 1 AND pass LIKE 'pbkdf2_sha256$%' LIMIT 1")
        .first();
      const canBootstrap = !usableAdmin && (!staff || (staff.role === 'admin' && !isPasswordHash(staff.pass)));
      if (canBootstrap && (await safeEqual(pass, env.ADMIN_PASSWORD))) {
        const id = staff?.id || 'admin-master';
        const adminLogin = env.ADMIN_LOGIN || 'Jangoenter';
        await db
          .prepare(
            'INSERT OR REPLACE INTO staff_accounts (id, role, login, pass, name, phone, branch_id, branch_name, created_at, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
          )
          .bind(id, 'admin', adminLogin, await hashPassword(pass), staff?.name || 'Super Admin', staff?.phone || '', null, null, new Date().toISOString().split('T')[0])
          .run();
        staff = { id, role: 'admin', login: adminLogin, name: staff?.name || 'Super Admin', branchId: null, branchName: null, isActive: 1 };
        authenticated = true;
      }
    }

    if (!staff || !authenticated) throw new HttpError(401, "Login yoki parol noto'g'ri!");
    if (!staff.isActive) throw new HttpError(403, 'Ushbu hisob admin tomonidan bloklangan!');
    if (adminOnly && staff.role !== 'admin') throw new HttpError(403, "Bu hisobda admin huquqi yo'q");

    const { token, expiresAt } = await createSession(db, {
      kind: 'staff',
      subjectId: staff.id,
      role: staff.role as Role,
      branchId: staff.branchId ?? null,
      name: staff.name || '',
      phone: staff.phone ?? null,
    });
    return json({
      success: true,
      role: staff.role,
      token,
      expiresAt,
      login: staff.login,
      staff: {
        id: staff.id,
        role: staff.role,
        name: staff.name,
        login: staff.login,
        pass: '',
        phone: staff.phone || '',
        branchId: staff.branchId ?? undefined,
        branchName: staff.branchName ?? undefined,
        isActive: true,
      },
    });
  }

  // Change own admin login & password
  if (path === '/api/admin/change-credentials' && method === 'POST') {
    const s = requireRole(session, ['admin']);
    const body = await readJson(request, 10_000);
    const currentPass = String(body.currentPass ?? '');
    const newLogin = str(body.newLogin, 64);
    const newPass = String(body.newPass ?? '');

    if (!(await rateLimit(db, `chcred:${s.subjectId}`, 5, 15 * 60_000))) throw new HttpError(429, "Juda ko'p urinish");
    if (!currentPass || !newLogin || !newPass) throw new HttpError(400, "Barcha maydonlar to'ldirilishi shart!");
    if (!/^[A-Za-z0-9_.-]{3,64}$/.test(newLogin)) throw new HttpError(400, "Login faqat harf, raqam, _ . - belgilaridan iborat bo'lsin");
    const passErr = validateNewPassword(newPass);
    if (passErr) throw new HttpError(400, passErr);

    const me = await db.prepare('SELECT pass FROM staff_accounts WHERE id = ?').bind(s.subjectId).first<any>();
    if (!me || !(await verifyPassword(currentPass, me.pass)).ok) throw new HttpError(403, "Hozirgi parol noto'g'ri kiritildi!");
    const taken = await db
      .prepare('SELECT id FROM staff_accounts WHERE LOWER(TRIM(login)) = ? AND id != ?')
      .bind(newLogin.toLowerCase(), s.subjectId)
      .first();
    if (taken) throw new HttpError(409, 'Bu login band');

    await db.prepare('UPDATE staff_accounts SET login = ?, pass = ? WHERE id = ?').bind(newLogin, await hashPassword(newPass), s.subjectId).run();
    // Log out every other session of this admin
    await deleteSessionsForSubject(db, s.subjectId);
    const { token } = await createSession(db, { ...s });
    return json({ success: true, message: 'Admin login va paroli muvaffaqiyatli yangilandi!', login: newLogin, token });
  }

  // ===================================================================
  // 2. DEVOPS (admin only)
  // ===================================================================

  if (path === '/api/admin/devops/sql' && method === 'POST') {
    requireRole(session, ['admin']);
    const body = await readJson(request, 20_000);
    const query = String(body.query || '').trim().replace(/;\s*$/, '');
    if (!query) throw new HttpError(400, "SQL so'rovi talab qilinadi");

    // Read-only console: a single SELECT / WITH ... SELECT / EXPLAIN / PRAGMA table_info statement.
    const upper = query.toUpperCase();
    const readOnly = /^(SELECT|WITH|EXPLAIN|PRAGMA\s+TABLE_INFO\s*\()/.test(upper);
    const forbidden = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|ATTACH|DETACH|VACUUM|REINDEX|TRUNCATE)\b/.test(upper);
    const secretTables = /\b(AUTH_SESSIONS|OTP_CODES|RATE_LIMITS|STAFF_ACCOUNTS|STAFF_BOT_LINKS)\b/.test(upper) || /\b(PASS|TOKEN|DELIVERY_CODE)\b/.test(upper);
    if (!readOnly || forbidden || query.includes(';')) {
      throw new HttpError(400, "Konsol faqat o'qish uchun: bitta SELECT so'rovi yuboring. O'zgartirishlar uchun admin paneldan foydalaning.");
    }
    if (secretTables) throw new HttpError(403, "Bu ma'lumotlarni konsol orqali o'qib bo'lmaydi");

    const start = performance.now();
    try {
      const res = await db.prepare(query).all<Record<string, unknown>>();
      return json({
        success: true,
        // SELECT * doesn't name the column, so it is removed from the rows too
        results: (res.results || []).slice(0, 500).map(({ delivery_code: _code, ...row }) => row),
        durationMs: Math.round((performance.now() - start) * 100) / 100,
        changes: 0,
      });
    } catch (e: any) {
      return json({ success: false, error: String(e?.message || 'SQL xatosi').slice(0, 300) }, 400);
    }
  }

  if (path === '/api/admin/devops/stats' && method === 'GET') {
    requireRole(session, ['admin']);
    const tables = ['orders', 'products', 'staff_accounts', 'branches', 'users', 'audit_logs'];
    const counts = await Promise.all(tables.map(t => db.prepare(`SELECT COUNT(*) as c FROM ${t}`).first<any>().catch(() => null)));
    return json({
      success: true,
      status: 'healthy',
      counts: {
        orders: counts[0]?.c || 0,
        products: counts[1]?.c || 0,
        staff: counts[2]?.c || 0,
        branches: counts[3]?.c || 0,
        users: counts[4]?.c || 0,
        auditLogs: counts[5]?.c || 0,
      },
      timestamp: Date.now(),
    });
  }

  if (path === '/api/admin/devops/export' && method === 'GET') {
    requireRole(session, ['admin']);
    const [orders, products, staff, branches, categories, banners, settings] = await Promise.all([
      db.prepare('SELECT * FROM orders').all(),
      db.prepare('SELECT * FROM products').all(),
      db.prepare('SELECT id, role, login, name, phone, branch_id, branch_name, created_at, is_active FROM staff_accounts').all(),
      db.prepare('SELECT * FROM branches').all(),
      db.prepare('SELECT * FROM categories').all(),
      db.prepare('SELECT * FROM banners').all(),
      db.prepare('SELECT * FROM app_settings').all(),
    ]);
    return json({
      exportedAt: new Date().toISOString(),
      orders: (orders.results as Record<string, unknown>[]).map(({ delivery_code: _code, ...row }) => row),
      products: products.results,
      staff: staff.results,
      branches: branches.results,
      categories: categories.results,
      banners: banners.results,
      settings: settings.results,
    });
  }

  // ===================================================================
  // 3. PAYMENTS
  // ===================================================================

  if (path.startsWith('/api/payment/')) {
    const res = await handlePaymentRoutes(request, env, path, method);
    if (res) return res;
  }

  // ===================================================================
  // 4. CATALOG (public read, admin write)
  // ===================================================================

  if (path === '/api/categories') {
    if (method === 'GET') {
      const now = Date.now();
      if (cachedCategories && now < cachedCategories.expiresAt) return json(cachedCategories.data);
      const { results } = await db
        .prepare('SELECT id, name_uz as nameUz, name_ru as nameRu, icon, badge, sort_order as sortOrder FROM categories ORDER BY sort_order ASC')
        .all();
      cachedCategories = { data: results, expiresAt: now + 60_000 };
      return json(results);
    }
    if (method === 'POST') {
      requireRole(session, ['admin']);
      const body = await readJson(request);
      const id = requireId(body.id);
      const nameUz = str(body.nameUz, 100);
      if (!nameUz) throw new HttpError(400, 'Kategoriya nomi kiritilishi shart');
      await db
        .prepare('INSERT OR REPLACE INTO categories (id, name_uz, name_ru, icon, badge, sort_order) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(id, nameUz, str(body.nameRu, 100, nameUz) || nameUz, str(body.icon, 10, '🍕') || '🍕', str(body.badge, 30) || null, num(body.sortOrder, 0, 0, 10_000))
        .run();
      cachedCategories = null;
      return json({ success: true, item: body });
    }
  }

  if (path.startsWith('/api/categories/')) {
    requireRole(session, ['admin']);
    const id = requireId(decodeURIComponent(path.slice('/api/categories/'.length)));
    if (method === 'DELETE') {
      await db.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
      cachedCategories = null;
      return json({ success: true });
    }
    if (method === 'PUT') {
      const body = await readJson(request);
      if (!str(body.nameUz, 100)) throw new HttpError(400, 'Kategoriya nomi kiritilishi shart');
      await db
        .prepare('UPDATE categories SET name_uz = ?, name_ru = ?, icon = ?, badge = ? WHERE id = ?')
        .bind(str(body.nameUz, 100), str(body.nameRu, 100), str(body.icon, 10, '🍕'), str(body.badge, 30) || null, id)
        .run();
      cachedCategories = null;
      return json({ success: true, item: body });
    }
  }

  if (path === '/api/products') {
    if (method === 'GET') {
      const { results } = await db
        .prepare(
          'SELECT id, category_id as categoryId, title_uz as titleUz, title_ru as titleRu, description_uz as descriptionUz, description_ru as descriptionRu, price, old_price as oldPrice, image, badge, in_stock as inStock, branch_id as branchId FROM products',
        )
        .all<any>();
      return json(results.map(r => ({ ...r, inStock: Boolean(r.inStock) })));
    }
    if (method === 'POST') {
      requireRole(session, ['admin']);
      const body = await readJson(request);
      const titleUz = str(body.titleUz, 150);
      if (!titleUz) throw new HttpError(400, 'Mahsulot nomi kiritilishi shart');
      const price = requirePrice(body.price);
      const oldPrice = parseOldPrice(body.oldPrice);
      await db
        .prepare(
          'INSERT OR REPLACE INTO products (id, category_id, title_uz, title_ru, description_uz, description_ru, price, old_price, image, badge, in_stock, branch_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          requireId(body.id),
          str(body.categoryId, 80),
          titleUz,
          str(body.titleRu, 150) || titleUz,
          str(body.descriptionUz, 2000),
          str(body.descriptionRu, 2000),
          price,
          oldPrice,
          imageValue(body.image),
          str(body.badge, 30) || null,
          body.inStock !== false ? 1 : 0,
          str(body.branchId, 80) || null,
        )
        .run();
      return json({ success: true, item: body });
    }
  }

  if (path.startsWith('/api/products/')) {
    const id = requireId(decodeURIComponent(path.slice('/api/products/'.length)));
    if (method === 'DELETE') {
      requireRole(session, ['admin']);
      await db.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
      return json({ success: true });
    }
    if (method === 'PUT' || method === 'PATCH') {
      // Kitchen staff may toggle stock; everything else is admin-only.
      const s = requireRole(session, ['admin', 'restaurant']);
      const body = await readJson(request);
      if (s.role !== 'admin') {
        if (body.inStock === undefined || Object.keys(body).some(k => k !== 'inStock' && k !== 'id')) {
          throw new HttpError(403, "Oshxona faqat mahsulot mavjudligini o'zgartira oladi");
        }
      }
      // Validate the price before ANY write, so a rejected request changes nothing
      if (s.role === 'admin' && (body.titleUz || body.price !== undefined)) requirePrice(body.price);
      const nextOldPrice = s.role === 'admin' && body.titleUz && body.oldPrice !== undefined ? parseOldPrice(body.oldPrice) : undefined;
      if (body.inStock !== undefined) {
        await db.prepare('UPDATE products SET in_stock = ? WHERE id = ?').bind(body.inStock ? 1 : 0, id).run();
      }
      if (s.role === 'admin') {
        if (body.titleUz) {
          const price = requirePrice(body.price);
          await db
            .prepare(
              'UPDATE products SET category_id = ?, title_uz = ?, title_ru = ?, description_uz = ?, description_ru = ?, price = ?, image = ? WHERE id = ?',
            )
            .bind(
              str(body.categoryId, 80),
              str(body.titleUz, 150),
              str(body.titleRu, 150) || str(body.titleUz, 150),
              str(body.descriptionUz, 2000),
              str(body.descriptionRu, 2000),
              price,
              imageValue(body.image),
              id,
            )
            .run();
          if (nextOldPrice !== undefined) {
            await db.prepare('UPDATE products SET old_price = ? WHERE id = ?').bind(nextOldPrice, id).run();
          }
        } else if (body.price !== undefined) {
          await db.prepare('UPDATE products SET price = ? WHERE id = ?').bind(requirePrice(body.price), id).run();
        }
      }
      return json({ success: true });
    }
  }

  // ===================================================================
  // 5. ORDERS
  // ===================================================================

  if (path === '/api/orders') {
    if (method === 'GET') return getOrders(request, env, url, session);
    if (method === 'POST') return createOrder(request, env, session, ctx);
  }

  if (path === '/api/courier/location' && method === 'POST') {
    const s = requireRole(session, ['courier', 'admin']);
    const data = await readJson(request, 5_000);
    if (data.status === 'offline') {
      // No coordinates needed; updated_at stays as the last real fix
      await db.prepare("UPDATE courier_locations SET status = 'offline' WHERE courier_id = ?").bind(s.subjectId).run();
      return json({ success: true });
    }
    const lat = num(data.lat, NaN, -90, 90);
    const lng = num(data.lng, NaN, -180, 180);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new HttpError(400, "Koordinatalar noto'g'ri");
    const status = ['available', 'delivering', 'offline'].includes(data.status) ? data.status : 'available';
    await db
      .prepare(
        'INSERT OR REPLACE INTO courier_locations (courier_id, name, phone, lat, lng, speed, accuracy, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(s.subjectId, s.name || 'Kuryer', s.phone, lat, lng, num(data.speed, 0, 0, 500), num(data.accuracy, 0, 0, 100_000), status, Date.now())
      .run();
    return json({ success: true });
  }

  if (path === '/api/couriers/live' && method === 'GET') {
    requireRole(session, ['admin']);
    const { results } = await db
      .prepare(
        'SELECT courier_id as courierId, name, phone, lat, lng, speed, accuracy, status, updated_at as updatedAt FROM courier_locations WHERE updated_at > ?',
      )
      .bind(Date.now() - 15 * 60_000)
      .all();
    return json(results);
  }

  if (path === '/api/courier/stats' && method === 'GET') {
    // The courier id always comes from the session, never from the query string
    const s = requireRole(session, ['courier']);
    return courierStats(db, s.subjectId);
  }

  if (path === '/api/restaurant/stats' && method === 'GET') {
    // Kitchen: the branch comes from the session. Admin: from ?branchId=
    const s = requireRole(session, ['restaurant', 'admin']);
    let branchId: string | undefined;
    if (s.role === 'restaurant') {
      if (!s.branchId) throw new HttpError(403, 'Filial biriktirilmagan');
      branchId = s.branchId;
    } else {
      branchId = url.searchParams.get('branchId') || undefined;
      if (!branchId) throw new HttpError(400, 'branchId kerak');
    }
    return branchDayStats(db, branchId);
  }

  if (path === '/api/orders/auto-dispatch' && method === 'POST') {
    requireRole(session, ['admin']);
    return autoDispatch(env, ctx);
  }

  const ratingPath = /^\/api\/orders\/([A-Za-z0-9_-]{3,40})\/rating$/.exec(path);
  if (ratingPath && method === 'POST') return rateOrderApi(request, env, ratingPath[1], session);

  const notReceivedPath = /^\/api\/orders\/([A-Za-z0-9_-]{3,40})\/not-received$/.exec(path);
  if (notReceivedPath && method === 'POST') return reportNotReceivedApi(request, env, notReceivedPath[1], session, ctx);

  if (path === '/api/admin/ratings' && method === 'GET') {
    requireRole(session, ['admin']);
    return json(await adminRatings(db));
  }

  if (path === '/api/orders/clear-history' && method === 'POST') return clearOrderHistory(request, env, session);

  if (path.startsWith('/api/orders/')) {
    const id = decodeURIComponent(path.slice('/api/orders/'.length));
    if (!ANY_ORDER_ID_RE.test(id)) throw new HttpError(400, "Buyurtma ID noto'g'ri");
    if (method === 'PATCH' || method === 'PUT') return updateOrder(request, env, id, session, ctx);
    if (method === 'DELETE') {
      // Orders are never deleted: they can be cancelled instead
      return json({ error: "Buyurtmani o'chirib bo'lmaydi. Uni bekor qilish mumkin." }, 405, { Allow: 'PATCH, PUT' });
    }
  }

  // ===================================================================
  // 6. STAFF ACCOUNTS (admin only, passwords never leave the server)
  // ===================================================================

  if (path === '/api/staff') {
    requireRole(session, ['admin']);
    if (method === 'GET') {
      const { results } = await db
        .prepare(
          'SELECT id, role, login, name, phone, branch_id as branchId, branch_name as branchName, created_at as createdAt, is_active as isActive FROM staff_accounts ORDER BY created_at DESC',
        )
        .all<any>();
      return json(results.map(r => ({ ...r, pass: '', isActive: Boolean(r.isActive) })));
    }
    if (method === 'POST') {
      const body = await readJson(request, 10_000);
      const role = body.role === 'courier' ? 'courier' : body.role === 'restaurant' ? 'restaurant' : null;
      if (!role) throw new HttpError(400, "Rol faqat 'restaurant' yoki 'courier' bo'lishi mumkin");
      const login = str(body.login, 64);
      if (!/^[A-Za-z0-9_.-]{3,64}$/.test(login)) throw new HttpError(400, "Login faqat harf, raqam, _ . - belgilaridan iborat bo'lsin");
      const passErr = validateNewPassword(body.pass);
      if (passErr) throw new HttpError(400, passErr);
      const taken = await db.prepare('SELECT id FROM staff_accounts WHERE LOWER(TRIM(login)) = ?').bind(login.toLowerCase()).first();
      if (taken) throw new HttpError(409, 'Bu login band');
      if (role === 'restaurant') {
        const br = await db.prepare('SELECT id FROM branches WHERE id = ?').bind(str(body.branchId, 80)).first();
        if (!br) throw new HttpError(400, 'Oshxona xodimi uchun filialni tanlang');
      }
      const id = ID_RE.test(String(body.id || '')) ? String(body.id) : `staff-${randomToken(8)}`;
      await db
        .prepare(
          'INSERT INTO staff_accounts (id, role, login, pass, name, phone, branch_id, branch_name, created_at, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          id,
          role,
          login,
          await hashPassword(body.pass),
          str(body.name, 100, 'Xodim'),
          str(body.phone, 30),
          str(body.branchId, 80) || null,
          str(body.branchName, 150) || null,
          new Date().toISOString().split('T')[0],
          body.isActive !== false ? 1 : 0,
        )
        .run();
      return json({ success: true, staff: { ...body, id, pass: '' } });
    }
  }

  if (path.startsWith('/api/staff/')) {
    const s = requireRole(session, ['admin']);
    const id = requireId(decodeURIComponent(path.slice('/api/staff/'.length)));
    const target = await db.prepare('SELECT id, role, branch_id, is_active FROM staff_accounts WHERE id = ?').bind(id).first<any>();
    if (!target) throw new HttpError(404, 'Xodim topilmadi');
    if (target.role === 'admin' && id !== s.subjectId) throw new HttpError(403, "Boshqa admin hisobini bu yerda o'zgartirib bo'lmaydi");

    if (method === 'DELETE') {
      if (id === s.subjectId) throw new HttpError(400, "O'z hisobingizni o'chira olmaysiz");
      await db.batch([
        db.prepare('DELETE FROM staff_accounts WHERE id = ?').bind(id),
        db.prepare('DELETE FROM staff_bot_links WHERE staff_id = ?').bind(id),
      ]);
      await deleteSessionsForSubject(db, id);
      return json({ success: true });
    }
    if (method === 'PUT' || method === 'PATCH') {
      const body = await readJson(request, 10_000);
      const updates: string[] = [];
      const bindings: unknown[] = [];
      let revokeSessions = false;
      if (body.name) { updates.push('name = ?'); bindings.push(str(body.name, 100)); }
      if (body.login) {
        const login = str(body.login, 64);
        if (!/^[A-Za-z0-9_.-]{3,64}$/.test(login)) throw new HttpError(400, "Login noto'g'ri");
        const taken = await db.prepare('SELECT id FROM staff_accounts WHERE LOWER(TRIM(login)) = ? AND id != ?').bind(login.toLowerCase(), id).first();
        if (taken) throw new HttpError(409, 'Bu login band');
        updates.push('login = ?'); bindings.push(login);
      }
      if (body.pass) {
        const passErr = validateNewPassword(body.pass);
        if (passErr) throw new HttpError(400, passErr);
        updates.push('pass = ?'); bindings.push(await hashPassword(body.pass));
        revokeSessions = true;
      }
      if (body.phone !== undefined) { updates.push('phone = ?'); bindings.push(str(body.phone, 30)); }
      // Sessions and the bot link end only when role, branch, password or activity REALLY change
      if (body.role && target.role !== 'admin') {
        if (body.role !== 'restaurant' && body.role !== 'courier') throw new HttpError(400, "Rol noto'g'ri");
        if (body.role !== target.role) {
          updates.push('role = ?'); bindings.push(body.role);
          revokeSessions = true;
        }
      }
      if (body.branchId !== undefined) {
        const nextBranch = str(body.branchId, 80) || null;
        if (nextBranch !== (target.branch_id || null)) {
          updates.push('branch_id = ?'); bindings.push(nextBranch);
          revokeSessions = true; // the session carries the branch
        }
      }
      if (body.branchName !== undefined) { updates.push('branch_name = ?'); bindings.push(str(body.branchName, 150) || null); }
      {
        const finalRole = body.role && target.role !== 'admin' ? body.role : target.role;
        const finalBranch = body.branchId !== undefined ? str(body.branchId, 80) || null : target.branch_id || null;
        const roleChanged = finalRole !== target.role;
        const branchChanged = finalBranch !== (target.branch_id || null);
        const activating = body.isActive !== undefined && !!body.isActive && !Number(target.is_active);
        // blocking, password, name and phone edits never need a valid branch (a deleted branch must not trap the account)
        if (finalRole === 'restaurant' && (roleChanged || branchChanged || activating)) {
          const br = finalBranch ? await db.prepare('SELECT id FROM branches WHERE id = ?').bind(finalBranch).first() : null;
          if (!br) throw new HttpError(400, 'Oshxona xodimi uchun filialni tanlang');
        }
      }
      if (body.isActive !== undefined && id !== s.subjectId) {
        const nextActive = body.isActive ? 1 : 0;
        if (nextActive !== (Number(target.is_active) ? 1 : 0)) {
          updates.push('is_active = ?'); bindings.push(nextActive);
          if (!nextActive) revokeSessions = true;
        }
      }
      if (updates.length > 0) {
        await db.prepare(`UPDATE staff_accounts SET ${updates.join(', ')} WHERE id = ?`).bind(...bindings, id).run();
      }
      if (revokeSessions) {
        await deleteSessionsForSubject(db, id);
        await db.prepare('DELETE FROM staff_bot_links WHERE staff_id = ?').bind(id).run();
      }
      return json({ success: true, staff: { ...body, pass: '' } });
    }
  }

  // ===================================================================
  // 7. BRANCHES
  // ===================================================================

  if (path === '/api/branches') {
    if (method === 'GET') {
      const now = Date.now();
      if (cachedBranches && now < cachedBranches.expiresAt) return json(cachedBranches.data);
      const { results } = await db
        .prepare(
          'SELECT id, name_uz as nameUz, name_ru as nameRu, address_uz as addressUz, address_ru as addressRu, phone, manager_name as managerName, work_hours as workHours, is_open as isOpen, status, rating FROM branches',
        )
        .all<any>();
      const mapped = results.map(r => ({ ...r, isOpen: r.isOpen === null || r.isOpen === undefined ? true : Boolean(r.isOpen) }));
      cachedBranches = { data: mapped, expiresAt: now + 60_000 };
      return json(mapped);
    }
    if (method === 'POST') {
      requireRole(session, ['admin']);
      const body = await readJson(request);
      const branchId = ID_RE.test(String(body.id || '')) ? String(body.id) : `b-${randomToken(6)}`;
      const nameUz = str(body.nameUz, 150, 'Yangi Filial') || 'Yangi Filial';
      const addressUz = str(body.addressUz, 300, 'Buvayda tumani') || 'Buvayda tumani';
      await db
        .prepare(
          'INSERT OR REPLACE INTO branches (id, name_uz, name_ru, address_uz, address_ru, phone, manager_name, work_hours, is_open, status, rating) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          branchId,
          nameUz,
          str(body.nameRu, 150) || nameUz,
          addressUz,
          str(body.addressRu, 300) || addressUz,
          str(body.phone, 30, '+998 (71) 200-88-00'),
          str(body.managerName, 100, 'Filial Rahbari'),
          str(body.workHours, 50, '09:00 - 02:00'),
          body.isOpen !== false ? 1 : 0,
          ['active', 'pending', 'blocked'].includes(body.status) ? body.status : 'active',
          num(body.rating, 4.9, 0, 5),
        )
        .run();
      cachedBranches = null;
      return json({ success: true, branch: { ...body, id: branchId } });
    }
  }

  if (path.startsWith('/api/branches/')) {
    requireRole(session, ['admin']);
    const id = requireId(decodeURIComponent(path.slice('/api/branches/'.length)));
    if (method === 'DELETE') {
      await db.prepare('DELETE FROM branches WHERE id = ?').bind(id).run();
      cachedBranches = null;
      return json({ success: true });
    }
    if (method === 'PUT' || method === 'PATCH') {
      const body = await readJson(request);
      const updates: string[] = [];
      const bindings: unknown[] = [];
      if (body.nameUz) { updates.push('name_uz = ?'); bindings.push(str(body.nameUz, 150)); }
      if (body.nameRu) { updates.push('name_ru = ?'); bindings.push(str(body.nameRu, 150)); }
      if (body.addressUz) { updates.push('address_uz = ?'); bindings.push(str(body.addressUz, 300)); }
      if (body.addressRu) { updates.push('address_ru = ?'); bindings.push(str(body.addressRu, 300)); }
      if (body.phone !== undefined) { updates.push('phone = ?'); bindings.push(str(body.phone, 30)); }
      if (body.managerName !== undefined) { updates.push('manager_name = ?'); bindings.push(str(body.managerName, 100)); }
      if (body.workHours) { updates.push('work_hours = ?'); bindings.push(str(body.workHours, 50)); }
      if (body.status && ['active', 'pending', 'blocked'].includes(body.status)) { updates.push('status = ?'); bindings.push(body.status); }
      if (body.isOpen !== undefined) { updates.push('is_open = ?'); bindings.push(body.isOpen ? 1 : 0); }
      if (body.rating !== undefined) { updates.push('rating = ?'); bindings.push(num(body.rating, 5, 0, 5)); }
      if (updates.length > 0) {
        await db.prepare(`UPDATE branches SET ${updates.join(', ')} WHERE id = ?`).bind(...bindings, id).run();
      }
      cachedBranches = null;
      return json({ success: true, branch: body });
    }
  }

  // ===================================================================
  // 8. PROMO CODES
  // ===================================================================

  if (path === '/api/promos') {
    if (method === 'GET') {
      const { results } = await db
        .prepare(
          `SELECT id, code, discount_type as discountType, discount_value as discountValue, min_order_amount as minOrderAmount, max_uses as maxUses, used_count as usedCount, is_active as isActive, description_uz as descriptionUz, created_at as createdAt, once_per_user as oncePerUser FROM promo_codes ${isAdmin ? '' : 'WHERE is_active = 1'} ORDER BY created_at DESC`,
        )
        .all<any>();
      return json(results.map(r => ({ ...r, isActive: Boolean(r.isActive), oncePerUser: Boolean(r.oncePerUser) })));
    }
    if (method === 'POST') {
      requireRole(session, ['admin']);
      const body = await readJson(request, 10_000);
      const discountType = body.discountType === 'fixed' ? 'fixed' : 'percentage';
      const promoId = ID_RE.test(String(body.id || '')) ? String(body.id) : `pr-${randomToken(6)}`;
      const code = str(body.code, 40).toUpperCase();
      const prev = await db.prepare('SELECT once_per_user FROM promo_codes WHERE id = ?').bind(promoId).first<any>();
      const oncePerUser =
        body.oncePerUser !== undefined
          ? Boolean(body.oncePerUser)
          : prev
            ? Boolean(prev.once_per_user)
            : /^WELCOME/.test(code) || /yangi mijoz/i.test(String(body.descriptionUz || ''));
      await db
        .prepare(
          'INSERT OR REPLACE INTO promo_codes (id, code, discount_type, discount_value, min_order_amount, max_uses, used_count, is_active, description_uz, created_at, once_per_user) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          promoId,
          code,
          discountType,
          discountType === 'percentage' ? num(body.discountValue, 10, 0, 100) : num(body.discountValue, 0, 0, 10_000_000),
          num(body.minOrderAmount, 0, 0, 100_000_000),
          num(body.maxUses, 500, 0, 10_000_000),
          num(body.usedCount, 0, 0, 10_000_000),
          body.isActive !== false ? 1 : 0,
          str(body.descriptionUz, 500),
          str(body.createdAt, 30) || new Date().toISOString().split('T')[0],
          oncePerUser ? 1 : 0,
        )
        .run();
      return json({ success: true, item: body });
    }
  }

  if (path.startsWith('/api/promos/')) {
    requireRole(session, ['admin']);
    const id = requireId(decodeURIComponent(path.slice('/api/promos/'.length)));
    if (method === 'DELETE') {
      await db.prepare('DELETE FROM promo_codes WHERE id = ?').bind(id).run();
      return json({ success: true });
    }
    if (method === 'PATCH' || method === 'PUT') {
      const body = await readJson(request, 10_000);
      if (body.isActive !== undefined) {
        await db.prepare('UPDATE promo_codes SET is_active = ? WHERE id = ?').bind(body.isActive ? 1 : 0, id).run();
      }
      return json({ success: true });
    }
  }

  // ===================================================================
  // 9. APP SETTINGS
  // ===================================================================

  if (path === '/api/settings') {
    if (method === 'GET') {
      // The Mini App shows only the payment methods that can really be used right now.
      return json({ ...(await loadSettings(db)), availablePaymentMethods: availablePaymentMethods(env), loyaltyEnabled: isLoyaltyEnabled(env) });
    }
    if (method === 'POST' || method === 'PUT') {
      requireRole(session, ['admin']);
      const body = await readJson(request, 20_000);
      // Keys missing from the request keep their CURRENT database value (never a stale cached one)
      const current = await loadSettings(db, true);
      const pick = (k: string, max: number) => (body[k] !== undefined ? str(body[k], max) : current[k]);
      await db
        .prepare(
          'INSERT OR REPLACE INTO app_settings (id, default_delivery_fee, free_delivery_threshold, min_order_amount, cashback_percent, platform_commission_rate, courier_payout_per_order, estimated_delivery_minutes, maintenance_mode, telegram_notifications_enabled, announcement_banner_uz, font_family, support_phone, support_telegram, support_address_uz, support_working_hours, accent_color, updated_at) VALUES ("global", ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          num(body.defaultDeliveryFee, current.defaultDeliveryFee, 0, 1_000_000),
          num(body.freeDeliveryThreshold, current.freeDeliveryThreshold, 0, 100_000_000),
          num(body.minOrderAmount, current.minOrderAmount, 0, 100_000_000),
          // While loyalty is off the stored percent is kept, whatever an old admin page sends
          isLoyaltyEnabled(env) ? num(body.cashbackPercent, current.cashbackPercent, 0, 100) : current.cashbackPercent,
          num(body.platformCommissionRate, current.platformCommissionRate, 0, 100),
          num(body.courierPayoutPerOrder, current.courierPayoutPerOrder, 0, 1_000_000),
          num(body.estimatedDeliveryMinutes, current.estimatedDeliveryMinutes, 1, 600),
          (body.maintenanceMode ?? current.maintenanceMode) ? 1 : 0,
          (body.telegramNotificationsEnabled ?? current.telegramNotificationsEnabled) ? 1 : 0,
          pick('announcementBannerUz', 500) || '',
          pick('fontFamily', 60),
          pick('supportPhone', 30),
          pick('supportTelegram', 60),
          pick('supportAddressUz', 300),
          pick('supportWorkingHours', 60),
          /^#[0-9a-fA-F]{3,8}$/.test(String(body.accentColor || '')) ? body.accentColor : current.accentColor,
          Date.now(),
        )
        .run();
      cachedAppSettings = null;
      return json({ success: true, settings: { ...(await loadSettings(db)), loyaltyEnabled: isLoyaltyEnabled(env) } });
    }
  }

  // ===================================================================
  // 10. AUDIT LOGS
  // ===================================================================

  if (path === '/api/audit-logs') {
    if (method === 'GET') {
      requireRole(session, ['admin']);
      const { results } = await db
        .prepare(
          'SELECT id, timestamp, role, actor_name as actorName, action, details, level, created_at as createdAt FROM audit_logs ORDER BY created_at DESC LIMIT 200',
        )
        .all();
      return json(results);
    }
    if (method === 'POST') {
      // Only signed-in users may write to the audit log; the actor identity comes from the session.
      requireSession(session);
      if (!(await rateLimit(db, `audit:${session?.subjectId || clientIp(request)}`, 60, 10 * 60_000))) {
        throw new HttpError(429, "Juda ko'p so'rov");
      }
      const body = await readJson(request, 10_000);
      const role = session ? session.role : 'customer';
      const actor = session?.kind === 'staff' ? session.name || role : str(body.actorName, 60, 'Mijoz');
      await db
        .prepare('INSERT INTO audit_logs (id, timestamp, role, actor_name, action, details, level, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(
          `log-${randomToken(12)}`,
          str(body.timestamp, 30) || new Date().toLocaleTimeString(),
          role,
          actor,
          str(body.action, 200),
          str(body.details, 1000),
          ['info', 'success', 'warning', 'alert'].includes(body.level) ? body.level : 'info',
          Date.now(),
        )
        .run();
      return json({ success: true });
    }
    if (method === 'DELETE') {
      // The action history is never erased
      return json({ error: "Harakatlar tarixini o'chirib bo'lmaydi." }, 405, { Allow: 'GET, POST' });
    }
  }

  // ===================================================================
  // 11. BANNERS & STORIES
  // ===================================================================

  if (path === '/api/banners') {
    if (method === 'GET') {
      const { results } = await db
        .prepare(
          'SELECT id, image, title_uz as titleUz, title_ru as titleRu, subtitle_uz as subtitleUz, subtitle_ru as subtitleRu, badge_uz as badgeUz, badge_ru as badgeRu, target_category_id as targetCategoryId, sort_order as sortOrder FROM banners ORDER BY sort_order ASC',
        )
        .all();
      return json(results);
    }
    if (method === 'POST') {
      requireRole(session, ['admin']);
      const body = await readJson(request);
      const titleUz = str(body.titleUz, 200);
      await db
        .prepare(
          'INSERT OR REPLACE INTO banners (id, image, title_uz, title_ru, subtitle_uz, subtitle_ru, badge_uz, badge_ru, target_category_id, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          requireId(body.id),
          imageValue(body.image),
          titleUz,
          str(body.titleRu, 200) || titleUz,
          str(body.subtitleUz, 300),
          str(body.subtitleRu, 300),
          str(body.badgeUz, 60),
          str(body.badgeRu, 60),
          str(body.targetCategoryId, 80) || null,
          num(body.sortOrder, 0, 0, 10_000),
        )
        .run();
      return json({ success: true, item: body });
    }
  }

  if (path.startsWith('/api/banners/')) {
    requireRole(session, ['admin']);
    const id = requireId(decodeURIComponent(path.slice('/api/banners/'.length)));
    if (method === 'DELETE') {
      await db.prepare('DELETE FROM banners WHERE id = ?').bind(id).run();
      return json({ success: true });
    }
    if (method === 'PUT') {
      const body = await readJson(request);
      const upd = await db
        .prepare('UPDATE banners SET image = ?, title_uz = ?, title_ru = ?, subtitle_uz = ?, subtitle_ru = ?, badge_uz = ?, badge_ru = ? WHERE id = ?')
        .bind(
          imageValue(body.image),
          str(body.titleUz, 200),
          str(body.titleRu, 200),
          str(body.subtitleUz, 300),
          str(body.subtitleRu, 300),
          str(body.badgeUz, 60),
          str(body.badgeRu, 60),
          id,
        )
        .run();
      if (!upd.meta?.changes) throw new HttpError(404, 'Topilmadi');
      return json({ success: true });
    }
  }

  if (path === '/api/stories') {
    if (method === 'GET') {
      const { results } = await db
        .prepare('SELECT id, title_uz as titleUz, title_ru as titleRu, thumbnail, slides_json as slidesJson, sort_order as sortOrder FROM stories ORDER BY sort_order ASC')
        .all<any>();
      return json(
        results.map(r => {
          let slides: unknown[] = [];
          try {
            slides = JSON.parse(r.slidesJson || '[]');
          } catch {}
          const { slidesJson: _ignored, ...rest } = r;
          return { ...rest, slides };
        }),
      );
    }
    if (method === 'POST') {
      requireRole(session, ['admin']);
      const body = await readJson(request);
      const titleUz = str(body.titleUz, 200);
      await db
        .prepare('INSERT OR REPLACE INTO stories (id, title_uz, title_ru, thumbnail, slides_json, sort_order) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(
          requireId(body.id),
          titleUz,
          str(body.titleRu, 200) || titleUz,
          imageValue(body.thumbnail),
          JSON.stringify(Array.isArray(body.slides) ? body.slides.slice(0, 30) : []),
          num(body.sortOrder, 0, 0, 10_000),
        )
        .run();
      return json({ success: true, item: body });
    }
  }

  if (path.startsWith('/api/stories/')) {
    requireRole(session, ['admin']);
    const id = requireId(decodeURIComponent(path.slice('/api/stories/'.length)));
    if (method === 'DELETE') {
      await db.prepare('DELETE FROM stories WHERE id = ?').bind(id).run();
      return json({ success: true });
    }
    if (method === 'PUT') {
      const body = await readJson(request);
      const upd = await db
        .prepare('UPDATE stories SET title_uz = ?, title_ru = ?, thumbnail = ?, slides_json = ? WHERE id = ?')
        .bind(
          str(body.titleUz, 200),
          str(body.titleRu, 200),
          imageValue(body.thumbnail),
          JSON.stringify(Array.isArray(body.slides) ? body.slides.slice(0, 30) : []),
          id,
        )
        .run();
      if (!upd.meta?.changes) throw new HttpError(404, 'Topilmadi');
      return json({ success: true });
    }
  }

  // ===================================================================
  // 12. CUSTOMERS (admin only)
  // ===================================================================

  if (path === '/api/customers') {
    requireRole(session, ['admin']);
    if (method === 'GET') {
      const { results } = await db
        .prepare(
          `SELECT u.id, u.phone, u.name, u.telegram_id as telegramId, u.coins, u.created_at as createdAt,
                  COUNT(o.id) as ordersCount,
                  COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total ELSE 0 END), 0) as totalSpent,
                  EXISTS (SELECT 1 FROM blocked_customers b WHERE b.phone = u.phone OR b.user_id = u.id OR (u.telegram_id IS NOT NULL AND b.telegram_id = u.telegram_id)) as isBlocked
             FROM users u
             LEFT JOIN orders o ON (o.phone = u.phone OR o.customer_phone = u.phone)
            GROUP BY u.id
            ORDER BY u.created_at DESC
            LIMIT 1000`,
        )
        .all<any>();
      return json(
        results.map(u => ({
          id: u.id,
          userId: u.id,
          name: u.name || 'Mijoz',
          phone: u.phone,
          coins: Number(u.coins) || 0,
          ordersCount: Number(u.ordersCount) || 0,
          totalSpent: Number(u.totalSpent) || 0,
          isBlocked: Boolean(Number(u.isBlocked)),
          username: u.telegramId ? `tg:${u.telegramId}` : '',
          registeredAt: new Date(Number(u.createdAt) || Date.now()).toISOString().split('T')[0],
        })),
      );
    }
    if (method === 'POST') {
      const body = await readJson(request, 10_000);
      const phone = normalizePhone(body.phone);
      if (!/^\+\d{9,15}$/.test(phone)) throw new HttpError(400, "Telefon raqami noto'g'ri");
      const exists = await db.prepare('SELECT id FROM users WHERE phone = ?').bind(phone).first();
      if (exists) throw new HttpError(409, "Bu raqam bilan mijoz allaqachon mavjud");
      const newId = `u_${randomToken(9)}`;
      const name = str(body.name, 50, 'Yangi Mijoz') || 'Yangi Mijoz';
      // An old admin page always sends 10000, so the value is ignored (not rejected) while loyalty is off
      const coins = isLoyaltyEnabled(env) ? num(body.coins, WELCOME_COINS, 0, 10_000_000) : 0;
      const createdAt = Date.now();
      await db
        .prepare('INSERT INTO users (id, phone, name, coins, token, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(newId, phone, name, coins, `unused_${randomToken(24)}`, createdAt)
        .run();
      return json({
        success: true,
        customer: {
          id: newId,
          userId: newId,
          name,
          phone,
          coins,
          ordersCount: 0,
          totalSpent: 0,
          isBlocked: false,
          username: '',
          registeredAt: new Date(createdAt).toISOString().split('T')[0],
        },
      });
    }
  }

  if (path.startsWith('/api/customers/')) {
    requireRole(session, ['admin']);
    const id = decodeURIComponent(path.slice('/api/customers/'.length)).slice(0, 80);
    if (method === 'DELETE') {
      const u = await db.prepare('SELECT id, phone FROM users WHERE id = ? OR phone = ?').bind(id, id).first<any>();
      if (u) {
        if (await isCustomerBlocked(db, u.phone, u.id)) {
          throw new HttpError(409, "Bloklangan mijozni o'chirib bo'lmaydi. Avval blokdan chiqaring.");
        }
        await db.prepare('DELETE FROM users WHERE id = ?').bind(u.id).run();
        await deleteSessionsForSubject(db, u.id);
      }
      return json({ success: true });
    }
    if (method === 'PUT' || method === 'PATCH') {
      const body = await readJson(request, 10_000);
      if (body.isBlocked !== undefined && typeof body.isBlocked !== 'boolean') throw new HttpError(400, "isBlocked true yoki false bo'lishi kerak");
      if (!isLoyaltyEnabled(env) && (body.coinsDelta !== undefined || body.coins !== undefined)) {
        throw new HttpError(409, "J-Coins hozir o'chirilgan", 'LOYALTY_DISABLED');
      }
      const updates: string[] = [];
      const bindings: unknown[] = [];
      if (body.name) { updates.push('name = ?'); bindings.push(str(body.name, 50)); }
      if (body.phone) {
        const phone = normalizePhone(body.phone);
        if (!/^\+\d{9,15}$/.test(phone)) throw new HttpError(400, "Telefon raqami noto'g'ri");
        updates.push('phone = ?'); bindings.push(phone);
      }
      if (body.coinsDelta !== undefined) {
        // Relative change, applied atomically in SQL so it can't overwrite a newer balance
        const delta = Math.trunc(Number(body.coinsDelta));
        if (!Number.isFinite(delta) || Math.abs(delta) > 10_000_000) throw new HttpError(400, "Bonus miqdori noto'g'ri");
        updates.push('coins = MAX(0, coins + ?)'); bindings.push(delta);
      } else if (body.coins !== undefined) { updates.push('coins = ?'); bindings.push(num(body.coins, 0, 0, 10_000_000)); }
      const u = await db.prepare('SELECT id, phone, name, telegram_id FROM users WHERE id = ? OR phone = ?').bind(id, id).first<any>();
      if (!u) throw new HttpError(404, 'Mijoz topilmadi');
      const wasBlocked = await isCustomerBlocked(db, u.phone, u.id);
      const tg = u.telegram_id ? Number(u.telegram_id) : null;
      const statements: D1PreparedStatement[] = [];
      if (updates.length > 0) statements.push(db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).bind(...bindings, u.id));
      const now = Date.now();
      const audit = (action: string, level: string) =>
        db
          .prepare('INSERT INTO audit_logs (id, timestamp, role, actor_name, action, details, level, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(`log-${randomToken(12)}`, new Date(now).toLocaleTimeString(), 'admin', session?.name || 'Admin', action, `${u.name || 'Mijoz'}, ${u.phone}, ${u.id}`, level, now);
      if (body.isBlocked === true) {
        if (!wasBlocked) {
          statements.push(
            db
              .prepare(
                'INSERT INTO blocked_customers (phone, user_id, telegram_id, blocked_at, blocked_by) VALUES (?, ?, ?, ?, ?) ON CONFLICT(phone) DO UPDATE SET user_id = excluded.user_id, telegram_id = COALESCE(excluded.telegram_id, blocked_customers.telegram_id)',
              )
              .bind(u.phone, u.id, tg, now, session?.name || 'admin'),
            audit('Mijoz bloklandi', 'alert'),
          );
        }
      } else if (body.isBlocked === false && wasBlocked) {
        statements.push(
          db.prepare('DELETE FROM blocked_customers WHERE phone = ? OR user_id = ? OR (? IS NOT NULL AND telegram_id = ?)').bind(u.phone, u.id, tg, tg),
          audit('Mijoz blokdan chiqarildi', 'warning'),
        );
      }
      // A blocked customer must not escape by changing the number: the new number is blocked in the same batch
      if (body.phone && normalizePhone(body.phone) !== u.phone && body.isBlocked !== false && (wasBlocked || body.isBlocked === true)) {
        statements.push(
          db
            .prepare('INSERT OR IGNORE INTO blocked_customers (phone, user_id, telegram_id, blocked_at, blocked_by) VALUES (?, ?, ?, ?, ?)')
            .bind(normalizePhone(body.phone), u.id, tg, now, session?.name || 'admin'),
        );
      }
      if (statements.length > 0) await db.batch(statements);
      // A new phone number means the old sessions (bound to the old phone) must end
      if (body.phone && normalizePhone(body.phone) !== u.phone) await deleteSessionsForSubject(db, u.id);
      return json({ success: true, customer: body });
    }
  }

  return json({ error: 'Endpoint topilmadi' }, 404);
}

// =========================================================================
// HELPERS
// =========================================================================

/** The old (crossed-out) price: empty means none; otherwise a whole so'm amount above zero. */
function parseOldPrice(value: unknown): number | null {
  if (value === undefined || value === null || value === '' || value === 0) return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0 || n > 100_000_000) throw new HttpError(400, "Eski narx noto'g'ri");
  return n;
}

/** Product prices are whole so'm amounts above zero. */
function requirePrice(value: unknown): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0 || n > 100_000_000) throw new HttpError(400, "Narx 0 dan katta butun son bo'lishi kerak");
  return n;
}

function requireId(value: unknown): string {
  const id = String(value ?? '');
  if (!ID_RE.test(id)) throw new HttpError(400, "ID noto'g'ri");
  return id;
}

/** Accepts http(s) URLs and inline image data URLs only (blocks javascript: etc.). */
function imageValue(value: unknown): string {
  const v = String(value ?? '').trim();
  if (!v) return '';
  if (/^https:\/\/[^\s"'<>]+$/i.test(v) && v.length <= 2000) return v;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= 1_400_000) return v;
  if (/^\/[A-Za-z0-9_./-]+$/.test(v) && v.length <= 300) return v; // local asset path
  throw new HttpError(400, "Rasm manzili noto'g'ri (faqat https:// yoki rasm fayli)");
}

/** Cash always; Click / Payme only with merchant secrets; in-app card / GPay only in test mode. */
function availablePaymentMethods(env: Env): string[] {
  const methods = ['cash'];
  if (env.CLICK_SERVICE_ID && env.CLICK_MERCHANT_ID && env.CLICK_SECRET_KEY) methods.push('click');
  if (env.PAYME_MERCHANT_ID && env.PAYME_KEY) methods.push('payme');
  if (env.PAYMENTS_TEST_MODE === 'true') methods.push('card', 'gpay');
  return methods;
}

const DEFAULT_SETTINGS = {
  defaultDeliveryFee: 15000,
  freeDeliveryThreshold: 120000,
  minOrderAmount: 35000, // stored, but not checked on orders
  cashbackPercent: 5,
  platformCommissionRate: 15,
  courierPayoutPerOrder: 15000,
  estimatedDeliveryMinutes: 30,
  maintenanceMode: false,
  telegramNotificationsEnabled: true,
  announcementBannerUz: '',
  fontFamily: 'Plus Jakarta Sans',
  supportPhone: '+998 (71) 200-88-00',
  supportTelegram: '@Jangoo_Tezkor_bot',
  supportAddressUz: "Buvayda tumani, Yangiqo'rg'on shaharchasi, Mustaqillik shoh ko'chasi, 1-uy",
  supportWorkingHours: 'Har kuni 09:00–02:00',
  accentColor: '#10b981',
};

async function loadSettings(db: D1Database, fresh = false): Promise<any> {
  const now = Date.now();
  if (!fresh && cachedAppSettings && now < cachedAppSettings.expiresAt) return cachedAppSettings.data;
  const row = await db
    .prepare(
      'SELECT default_delivery_fee as defaultDeliveryFee, free_delivery_threshold as freeDeliveryThreshold, min_order_amount as minOrderAmount, cashback_percent as cashbackPercent, platform_commission_rate as platformCommissionRate, courier_payout_per_order as courierPayoutPerOrder, estimated_delivery_minutes as estimatedDeliveryMinutes, maintenance_mode as maintenanceMode, telegram_notifications_enabled as telegramNotificationsEnabled, announcement_banner_uz as announcementBannerUz, font_family as fontFamily, support_phone as supportPhone, support_telegram as supportTelegram, support_address_uz as supportAddressUz, support_working_hours as supportWorkingHours, accent_color as accentColor FROM app_settings WHERE id = "global"',
    )
    .first<any>()
    .catch(() => null);

  const data: any = { ...DEFAULT_SETTINGS };
  if (row) {
    for (const [k, v] of Object.entries(row)) if (v !== null && v !== undefined && v !== '') data[k] = v;
    data.maintenanceMode = Boolean(row.maintenanceMode);
    data.telegramNotificationsEnabled = row.telegramNotificationsEnabled === null ? true : Boolean(row.telegramNotificationsEnabled);
  }
  cachedAppSettings = { data, expiresAt: now + 30_000 };
  return data;
}

function formatOrderRow(r: any) {
  let items: any[] = [];
  try {
    items = JSON.parse(r.itemsJson || '[]');
  } catch {}
  const normalizedItems = (Array.isArray(items) ? items : []).map((i: any) => {
    const qty = Math.max(1, Number(i.quantity) || 1);
    const unitPrice = Number(i.product?.price ?? i.price ?? 0);
    const titleUz = i.product?.titleUz || i.product?.title || i.title || 'Taom';
    return {
      ...i,
      quantity: qty,
      totalItemPrice: Number(i.totalItemPrice ?? unitPrice * qty),
      product: {
        id: i.product?.id || i.productId || 'p1',
        titleUz,
        titleRu: i.product?.titleRu || titleUz,
        price: unitPrice,
        image: i.product?.image || i.image || '',
        categoryId: i.product?.categoryId || 'taomlar',
        ...i.product,
      },
    };
  });
  const { itemsJson: _ignored, statusTimesJson, isPaid, courierId, courierName, courierPhone, courierPayout, ratingJson, canRateCourier: rateCourier, codeLocked, canReportNotReceived: canReport, ...rest } = r;
  const courierFields: Record<string, unknown> = {};
  if (courierId) {
    courierFields.courierId = courierId;
    if (courierName) courierFields.courierName = courierName;
    if (courierPhone) courierFields.courierPhone = courierPhone;
  }
  if (courierPayout !== null && courierPayout !== undefined) courierFields.courierPayout = Number(courierPayout) || 0;
  let statusTimes: Record<string, number> | undefined;
  if (statusTimesJson) {
    try {
      const raw = JSON.parse(statusTimesJson);
      statusTimes = {};
      for (const [k, v] of Object.entries(raw || {})) if (Number.isFinite(Number(v))) statusTimes[k] = Number(v);
    } catch {}
  }
  return {
    ...rest,
    ...courierFields,
    ...(isPaid !== undefined ? { isPaid: Boolean(Number(isPaid)) } : {}),
    ...(statusTimes ? { statusTimes } : {}),
    ...(ratingJson ? { rating: JSON.parse(ratingJson) } : {}),
    ...(rateCourier !== undefined ? { canRateCourier: Boolean(Number(rateCourier)) } : {}),
    ...(codeLocked !== undefined ? { codeLocked: Boolean(Number(codeLocked)) } : {}),
    ...(canReport !== undefined ? { canReportNotReceived: Boolean(Number(canReport)) } : {}),
    items: normalizedItems,
    total: Number(r.total) || 0,
    subtotal: Number(r.subtotal) || 0,
    deliveryFee: Number(r.deliveryFee) || 0,
    discount: Number(r.discount) || 0,
  };
}

const ORDER_COLUMNS =
  'id, date, items_json as itemsJson, subtotal, delivery_fee as deliveryFee, discount, total, status, delivery_type as deliveryType, address, customer_name as customerName, customer_phone as customerPhone, branch_id as branchId, payment_method as paymentMethod, phone, eta, note, cancel_reason as cancelReason, cancelled_by as cancelledBy, created_at as createdAt';
const STATUS_TIMES_COLUMN = '(SELECT json_group_object(status, at) FROM order_status_events e WHERE e.order_id = orders.id) as statusTimesJson';
// Customers never get courier details; staff also get payment state and status times.
const ORDER_COLUMNS_STAFF = `${ORDER_COLUMNS}, delivery_lat as lat, delivery_lng as lng, courier_id as courierId, courier_name as courierName, courier_phone as courierPhone, courier_payout as courierPayout, EXISTS(SELECT 1 FROM payments p WHERE p.order_id = orders.id AND p.status = 'paid') as isPaid, ${STATUS_TIMES_COLUMN}`;
const ORDER_COLUMNS_CUSTOMER = `${ORDER_COLUMNS}, delivery_lat as lat, delivery_lng as lng, ${STATUS_TIMES_COLUMN}`;
// Ratings are shown only to the admin and to the logged-in customer who owns the order.
const RATING_COLUMN = "(SELECT json_object('foodStars', r.food_stars, 'courierStars', r.courier_stars, 'comment', r.comment) FROM order_ratings r WHERE r.order_id = orders.id) as ratingJson";
// The delivery code itself is selected ONLY for the owner (and only while the courier is on the way).
const ORDER_COLUMNS_ADMIN = `${ORDER_COLUMNS_STAFF}, ${RATING_COLUMN}, courier_taken_at as courierTakenAt, delivery_confirmed_by as deliveryConfirmedBy, not_received_at as notReceivedAt, (status = 'delivering' AND COALESCE(delivery_code_tries, 0) >= ${DELIVERY_CODE_MAX_TRIES}) as codeLocked`;
const ORDER_COLUMNS_OWNER = `${ORDER_COLUMNS_CUSTOMER}, ${RATING_COLUMN}, (status = 'completed' AND ${COURIER_RATEABLE_SQL}) as canRateCourier, CASE WHEN status = 'delivering' THEN delivery_code END as deliveryCode, not_received_at as notReceivedAt, (${CAN_REPORT_SQL}) as canReportNotReceived`;

/**
 * Admin sees all orders; kitchen staff see their branch; couriers see only
 * orders that are still in progress; a logged-in customer sees their own; an
 * anonymous customer can only poll the status of orders whose (unguessable)
 * ids they already hold, without personal data.
 */
async function getOrders(request: Request, env: Env, url: URL, session: Session | null): Promise<Response> {
  const db = env.DB;
  let stmt: D1PreparedStatement | null = null;
  let anonymous = false;
  let customerScope = false;

  if (session?.role === 'admin') {
    stmt = db.prepare(`SELECT ${ORDER_COLUMNS_ADMIN} FROM orders ORDER BY created_at DESC LIMIT 200`);
  } else if (session?.role === 'restaurant' && session.branchId) {
    stmt = db
      .prepare(`SELECT ${ORDER_COLUMNS_STAFF} FROM orders WHERE branch_id = ? OR branch_id IS NULL OR branch_id = '' ORDER BY created_at DESC LIMIT 200`)
      .bind(session.branchId);
  } else if (session?.role === 'restaurant') {
    // Kitchen account without a branch (legacy): recent orders only
    stmt = db.prepare(`SELECT ${ORDER_COLUMNS_STAFF} FROM orders WHERE created_at > ? ORDER BY created_at DESC LIMIT 200`).bind(Date.now() - DAY_MS);
  } else if (session?.role === 'courier') {
    // Delivery orders being cooked / waiting for a courier, plus the ones this courier took. Never pickup.
    stmt = db
      .prepare(
        `SELECT ${ORDER_COLUMNS_STAFF} FROM orders WHERE COALESCE(delivery_type, 'delivery') != 'pickup' AND (status IN ('cooking', 'ready') OR (status = 'delivering' AND (courier_id = ? OR courier_id IS NULL OR courier_id = ''))) ORDER BY created_at DESC LIMIT 200`,
      )
      .bind(session.subjectId);
  } else if (session?.kind === 'user' && session.phone) {
    customerScope = true;
    // Optional `ids` narrows the poll to specific orders; the phone filter always stays.
    const wanted = (url.searchParams.get('ids') || '')
      .split(',')
      .map(s => s.trim())
      .filter(s => NEW_ORDER_ID_RE.test(s))
      .slice(0, 50);
    if (wanted.length > 0) {
      stmt = db
        .prepare(
          `SELECT ${ORDER_COLUMNS_OWNER} FROM orders WHERE (phone = ? OR customer_phone = ?) AND id IN (${wanted.map(() => '?').join(',')}) ORDER BY created_at DESC`,
        )
        .bind(session.phone, session.phone, ...wanted);
    } else {
      stmt = db.prepare(`SELECT ${ORDER_COLUMNS_OWNER} FROM orders WHERE (phone = ? OR customer_phone = ?) AND ${CUSTOMER_VISIBLE_SQL} ORDER BY created_at DESC LIMIT 50`).bind(session.phone, session.phone);
    }
  } else {
    // A sent-but-invalid token with no ids must not look like an empty guest list
    if (!url.searchParams.get('ids') && /^Bearer\s+\S+/i.test(request.headers.get('Authorization') || '')) {
      return json({ error: 'Qayta kiring' }, 401, { 'Cache-Control': 'no-store' });
    }
    const ids = (url.searchParams.get('ids') || '')
      .split(',')
      .map(s => s.trim())
      .filter(s => NEW_ORDER_ID_RE.test(s))
      .slice(0, 20);
    if (ids.length === 0) return json([], 200, { 'Cache-Control': 'no-store' });
    stmt = db.prepare(`SELECT ${ORDER_COLUMNS_CUSTOMER} FROM orders WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY created_at DESC`).bind(...ids);
    anonymous = true;
  }

  const { results } = await stmt.all<any>();
  const formatted = results.map(formatOrderRow).map(o => {
    if (!anonymous) return o;
    // Order id alone never reveals who ordered or where to
    const { customerName: _n, customerPhone: _cp, phone: _p, address: _a, note: _note, lat: _lat, lng: _lng, ...rest } = o;
    return rest;
  });
  const etag = `W/"${(await sha256Hex(JSON.stringify(formatted))).slice(0, 24)}"`;
  const headers: Record<string, string> = { ETag: etag, 'X-Orders-Version': etag, 'Cache-Control': 'private, no-cache', Vary: 'Authorization' };
  // Tells the client this is the full list of a logged-in customer (not a guest answer)
  if (customerScope) headers['X-Orders-Scope'] = 'customer';
  const clientTag = request.headers.get('If-None-Match') || request.headers.get('X-Orders-Version');
  if (clientTag && clientTag === etag) return new Response(null, { status: 304, headers });
  return json(formatted, 200, headers);
}

/**
 * A customer is blocked when their phone, their user id or their CURRENT Telegram account is in blocked_customers.
 * For a staff session only the order phone is checked (userId is null).
 */
async function isCustomerBlocked(db: D1Database, phone: string, userId: string | null): Promise<boolean> {
  let tg: number | null = null;
  if (userId) {
    const u = await db.prepare('SELECT telegram_id FROM users WHERE id = ?').bind(userId).first<any>();
    tg = u?.telegram_id ? Number(u.telegram_id) : null;
  }
  const row = await db
    .prepare('SELECT 1 AS ok FROM blocked_customers WHERE phone = ? OR (? IS NOT NULL AND user_id = ?) OR (? IS NOT NULL AND telegram_id = ?) LIMIT 1')
    .bind(phone, userId, userId, tg, tg)
    .first();
  return Boolean(row);
}

async function createOrder(request: Request, env: Env, session: Session | null, ctx: ExecutionContext): Promise<Response> {
  const db = env.DB;
  // Orders need a verified phone: a customer session (OTP via Telegram) or a staff session.
  if (!session) throw new HttpError(401, 'Buyurtma berish uchun avval telefon raqamingizni tasdiqlang (Kirish).');
  const body = await readJson(request, 200_000);

  const phone = normalizePhone(session.kind === 'user' && session.phone ? session.phone : body.customerPhone || body.phone);
  if (!/^\+\d{9,15}$/.test(phone)) throw new HttpError(400, "Telefon raqami noto'g'ri");

  // ---- Idempotency: one checkout attempt = one key. A double tap, a Telegram MainButton
  // pressed twice or a network retry returns the order that already exists. ----
  const rawKey = String(request.headers.get('Idempotency-Key') || request.headers.get('X-Idempotency-Key') || body.clientRequestId || '');
  const clientRequestId = /^[A-Za-z0-9_-]{8,64}$/.test(rawKey) ? rawKey : null;
  const replay = async (): Promise<Response | null> => {
    const lookups: D1PreparedStatement[] = [];
    if (clientRequestId) lookups.push(db.prepare(`SELECT ${ORDER_COLUMNS_CUSTOMER} FROM orders WHERE client_request_id = ?`).bind(clientRequestId));
    if (NEW_ORDER_ID_RE.test(String(body.id || ''))) lookups.push(db.prepare(`SELECT ${ORDER_COLUMNS_CUSTOMER} FROM orders WHERE id = ?`).bind(String(body.id)));
    for (const stmt of lookups) {
      const existing = await stmt.first<any>();
      if (!existing) continue;
      if (normalizePhone(existing.phone) !== phone) throw new HttpError(409, "Bu buyurtma identifikatori band. Sahifani yangilab, qayta urinib ko'ring.");
      return json({ success: true, order: formatOrderRow(existing), orderId: existing.id, replayed: true }, 200, { 'X-Idempotent-Replay': 'true' });
    }
    return null;
  };
  const replayed = await replay();
  if (replayed) return replayed;

  if (!(await rateLimit(db, `order-ip:${clientIp(request)}`, IP_FLOOD_LIMIT, 10 * 60_000))) {
    throw new HttpError(429, "Juda ko'p buyurtma yuborildi. Birozdan keyin urinib ko'ring.");
  }

  // ---- Shop rules (always read fresh from the database, never from a cached copy) ----
  // A rejected attempt does not count towards the customer's order limit.
  const settings = await loadSettings(db, true);
  const tel = String(settings.supportPhone || '');
  const reject = async (status: number, uz: string, ru: string, code: string, extra: Record<string, unknown> = {}): Promise<never> => {
    const again = await replay();
    if (again) throw again;
    throw new HttpError(status, uz, code, { errorRu: ru, ...extra });
  };
  try {
    if (await isCustomerBlocked(db, phone, session.kind === 'user' ? session.subjectId : null)) {
      await reject(
        403,
        `Sizning raqamingizdan buyurtma qabul qilinmaydi. Savol bo'lsa, qo'ng'iroq qiling: ${tel}`,
        `Заказы с вашего номера не принимаются. Если есть вопросы, позвоните: ${tel}`,
        'CUSTOMER_BLOCKED',
        { supportPhone: tel },
      );
    }
    if (settings.maintenanceMode) {
      await reject(
        503,
        `Hozir texnik ishlar ketmoqda, buyurtma vaqtincha qabul qilinmaydi. Savatingiz saqlanadi. Savollar uchun: ${tel}`,
        `Сейчас идут технические работы, заказы временно не принимаются. Корзина сохранится. Вопросы: ${tel}`,
        'MAINTENANCE',
      );
    }
    // An old app may still send coins: refuse before anything is written, so the price can't change silently
    if (session.kind === 'user' && num(body.coinsUsed, 0, 0, 10_000) > 0 && !isLoyaltyEnabled(env)) {
      await reject(
        409,
        "J-Coins bilan to'lash hozir o'chirilgan. Savatda J-Coins chegirmasini bekor qiling yoki ilovani yopib qayta oching. Savatingiz saqlanadi.",
        'Оплата J-Coins сейчас отключена. Отмените скидку J-Coins в корзине или перезапустите приложение. Корзина сохранится.',
        'LOYALTY_DISABLED',
      );
    }
  } catch (e) {
    if (e instanceof Response) return e;
    throw e;
  }

  // Only real branches are accepted; an unknown one falls back to the main branch
  let branchId = str(body.branchId, 80);
  type BranchRow = { id: string; name_uz: string | null; name_ru: string | null; is_open: number | null; status: string | null; work_hours: string | null };
  const loadBranch = (bid: string) =>
    db.prepare('SELECT id, name_uz, name_ru, is_open, status, work_hours FROM branches WHERE id = ?').bind(bid).first<BranchRow>();
  let branchRow: BranchRow | null = branchId && ID_RE.test(branchId) ? await loadBranch(branchId) : null;
  if (!branchRow) {
    branchId = 'b-buv-markaz';
    branchRow = await loadBranch(branchId);
  }
  if (branchRow) {
    const state = getBranchState(
      { isOpen: branchRow.is_open === null || branchRow.is_open === undefined || Number(branchRow.is_open) !== 0, status: branchRow.status, workHours: branchRow.work_hours || '' },
      Date.now(),
    );
    if (!state.open) {
      const nameUz = branchRow.name_uz || branchRow.id;
      const nameRu = branchRow.name_ru || nameUz;
      try {
        if (state.reason === 'hours' && state.opensAt) {
          await reject(
            409,
            `"${nameUz}" hozir yopiq, soat ${state.opensAt} da ochiladi.`,
            `«${nameRu}» сейчас закрыт, откроется в ${state.opensAt}.`,
            'BRANCH_CLOSED',
            { branchId: branchRow.id, opensAt: state.opensAt },
          );
        }
        await reject(
          409,
          `"${nameUz}" vaqtincha yopiq. Boshqa oshxonani tanlang yoki keyinroq urinib ko'ring.`,
          `«${nameRu}» временно закрыт. Выберите другую кухню или попробуйте позже.`,
          'BRANCH_CLOSED',
          { branchId: branchRow.id },
        );
      } catch (e) {
        if (e instanceof Response) return e;
        throw e;
      }
    }
  }

  if (!(await rateLimit(db, `order:${session.subjectId}`, 10, 10 * 60_000))) {
    throw new HttpError(429, "Juda ko'p buyurtma yuborildi. Birozdan keyin urinib ko'ring.");
  }

  // ---- Items: prices always come from the database ----
  const rawItems: any[] = Array.isArray(body.items) ? body.items.slice(0, 51) : [];
  if (rawItems.length === 0 || rawItems.length > 50) throw new HttpError(400, "Savatcha bo'sh yoki juda katta");
  const productIds = [...new Set(rawItems.map(i => String(i?.product?.id ?? i?.productId ?? '')))];
  if (productIds.some(id => !ID_RE.test(id))) throw new HttpError(400, "Mahsulot ID noto'g'ri");
  const { results: dbProducts } = await db
    .prepare(
      `SELECT id, category_id, title_uz, title_ru, price, image, in_stock FROM products WHERE id IN (${productIds.map(() => '?').join(',')})`,
    )
    .bind(...productIds)
    .all<any>();
  const byId = new Map(dbProducts.map(p => [String(p.id), p]));

  let subtotal = 0;
  const items = rawItems.map(raw => {
    const pid = String(raw?.product?.id ?? raw?.productId ?? '');
    const p = byId.get(pid);
    if (!p) throw new HttpError(400, `Mahsulot topilmadi: ${pid}`);
    if (!p.in_stock) throw new HttpError(409, `"${p.title_uz}" hozir mavjud emas`);
    const quantity = Math.round(num(raw.quantity, 1, 1, 50));
    const base = Number(p.price) * quantity;
    // Sizes / add-ons are priced client-side, so the line total may be higher than the
    // base price but never lower than it.
    const line = Math.max(base, Math.round(num(raw.totalItemPrice, base, 0, 50_000_000)));
    subtotal += line;
    const cleanOption = (o: any) =>
      o && typeof o === 'object'
        ? { id: str(o.id, 60), nameUz: str(o.nameUz, 80), nameRu: str(o.nameRu, 80), price: num(o.price ?? o.priceDelta, 0, -10_000_000, 10_000_000) }
        : undefined;
    return {
      cartItemId: str(raw.cartItemId, 120),
      quantity,
      totalItemPrice: line,
      remarks: str(raw.remarks, 200) || undefined,
      selectedSize: cleanOption(raw.selectedSize),
      selectedAddons: Array.isArray(raw.selectedAddons) ? raw.selectedAddons.slice(0, 20).map(cleanOption) : [],
      product: {
        id: String(p.id),
        categoryId: p.category_id,
        titleUz: p.title_uz,
        titleRu: p.title_ru || p.title_uz,
        price: Number(p.price),
        // inline (data:) photos would bloat items_json; screens take the photo from the current product
        image: p.image && !String(p.image).startsWith('data:') ? p.image : '',
      },
    };
  });

  // ---- Delivery fee, promo code and coins are recomputed server-side ----
  const deliveryType = body.deliveryType === 'pickup' ? 'pickup' : 'delivery';
  const la = Number(body.lat);
  const lo = Number(body.lng);
  const hasGeo = deliveryType === 'delivery' && body.lat != null && body.lng != null && Number.isFinite(la) && Number.isFinite(lo) && la > 37 && la < 46 && lo > 55 && lo < 74; // Uzbekistan bbox
  const lat = hasGeo ? Math.round(la * 1e6) / 1e6 : null;
  const lng = hasGeo ? Math.round(lo * 1e6) / 1e6 : null;
  let address = str(body.address, 300);
  if (deliveryType === 'delivery' && !address && hasGeo) address = `Xaritadagi nuqta (${lat!.toFixed(5)}, ${lng!.toFixed(5)})`;
  if (deliveryType === 'delivery' && !address) throw new HttpError(400, "Manzilni kiriting yoki xaritada nuqtani belgilang");
  const deliveryFee =
    deliveryType === 'pickup' || subtotal >= Number(settings.freeDeliveryThreshold) ? 0 : Number(settings.defaultDeliveryFee) || 0;

  let promoDiscount = 0;
  const promoCode = str(body.promoCode, 40).toUpperCase();
  let promoId: string | null = null;
  let promoOncePerUser = false;
  if (promoCode) {
    const promo = await db
      .prepare('SELECT id, discount_type, discount_value, min_order_amount, max_uses, used_count, once_per_user FROM promo_codes WHERE code = ? AND is_active = 1')
      .bind(promoCode)
      .first<any>();
    if (promo && Number(promo.once_per_user)) {
      const used = await db.prepare('SELECT order_id FROM promo_redemptions WHERE promo_id = ? AND phone = ?').bind(promo.id, phone).first();
      if (used) {
        // The same request may have just been saved by a parallel retry: answer with that order
        const again = await replay();
        if (again) return again;
        throw new HttpError(409, `"${promoCode}" promo kodini allaqachon ishlatgansiz`);
      }
      promoOncePerUser = true;
    }
    if (promo && subtotal >= Number(promo.min_order_amount || 0) && (!promo.max_uses || Number(promo.used_count) < Number(promo.max_uses))) {
      promoDiscount =
        promo.discount_type === 'percentage'
          ? Math.round((subtotal * Math.min(100, Number(promo.discount_value))) / 100)
          : Math.min(subtotal, Number(promo.discount_value));
      promoId = promo.id;
    }
  }

  let coinsUsed = 0;
  let userId: string | null = null;
  if (session?.kind === 'user') {
    const u = await db.prepare('SELECT id, coins FROM users WHERE id = ?').bind(session.subjectId).first<any>();
    if (u) {
      userId = u.id;
      coinsUsed = isLoyaltyEnabled(env) ? Math.floor(Math.min(num(body.coinsUsed, 0, 0, 10_000), Number(u.coins) || 0, subtotal * 0.3)) : 0;
    }
  }

  const minimumTotal = Math.max(0, subtotal - promoDiscount - coinsUsed + deliveryFee);
  // The total is always the server-computed one (subtotal - promo - coins + delivery); a client value is ignored.
  const total = minimumTotal;

  // ---- Order id (client-generated for offline-first UX, must be unguessable) ----
  // replay() above already returned when this id exists.
  const id = NEW_ORDER_ID_RE.test(String(body.id || ''))
    ? String(body.id)
    : `JG-${randomToken(9).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10).padEnd(10, '0')}`;

  const createdAt = Date.now();
  // Only methods that are actually configured (an order can't be "paid" by an unconnected provider)
  const paymentMethod = PAYMENT_METHODS.includes(body.paymentMethod) && availablePaymentMethods(env).includes(body.paymentMethod) ? body.paymentMethod : 'cash';
  const order = {
    id,
    date: 'Hozir',
    items,
    subtotal,
    deliveryFee,
    discount: promoDiscount + coinsUsed,
    total,
    status: 'received',
    deliveryType,
    address,
    lat,
    lng,
    customerName: str(body.customerName, 80),
    customerPhone: phone,
    branchId,
    paymentMethod,
    phone,
    eta: deliveryType === 'delivery' ? `~${Number(settings.estimatedDeliveryMinutes) || 30} daqiqa` : '10-15 daqiqa',
    note: str(body.note, 1000) || null,
    createdAt,
    statusTimes: { received: createdAt } as Record<string, number>,
  };

  // Coins are taken first and only if the balance still covers them (two parallel orders
  // can't spend the same coins); they are given back if the order can't be saved.
  if (userId && coinsUsed > 0) {
    const taken = await db
      .prepare('UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?')
      .bind(coinsUsed, userId, coinsUsed)
      .run();
    if (!taken.meta?.changes) {
      const again = await replay();
      if (again) return again;
      throw new HttpError(409, "J-Coins balansi o'zgardi. Savatni yangilab, qayta urinib ko'ring.");
    }
  }
  // The order, its one-per-customer redemption and the code's use count are ONE batch (one transaction):
  // two parallel orders with the same code cannot both get the discount, and a failure leaves nothing behind.
  const statements = [
    db
      .prepare(
        'INSERT INTO orders (id, date, items_json, subtotal, delivery_fee, discount, total, status, delivery_type, address, customer_name, customer_phone, branch_id, payment_method, phone, eta, note, cancel_reason, cancelled_by, created_at, user_id, coins_used, cashback_amount, coins_refunded, client_request_id, delivery_lat, delivery_lng, promo_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, 0, 0, ?, ?, ?, ?)',
      )
      .bind(
        order.id, order.date, JSON.stringify(items), order.subtotal, order.deliveryFee, order.discount, order.total, order.status,
        order.deliveryType, order.address, order.customerName, order.customerPhone, order.branchId, order.paymentMethod, order.phone,
        order.eta, order.note, createdAt, userId, coinsUsed, clientRequestId, lat, lng, promoId,
      ),
  ];
  if (promoId && promoOncePerUser) {
    // Plain INSERT: a primary-key clash (the customer already has this code) rolls the whole batch back
    statements.push(
      db.prepare('INSERT INTO promo_redemptions (promo_id, phone, order_id, created_at) VALUES (?, ?, ?, ?)').bind(promoId, phone, id, createdAt),
    );
  }
  if (promoId) statements.push(db.prepare('UPDATE promo_codes SET used_count = COALESCE(used_count, 0) + 1 WHERE id = ?').bind(promoId));
  try {
    await db.batch(statements);
  } catch (e) {
    if (userId && coinsUsed > 0) {
      await db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').bind(coinsUsed, userId).run();
    }
    // A parallel request with the same key/id won the race: answer with its order.
    if (/UNIQUE|constraint/i.test(String((e as any)?.message || e))) {
      const again = await replay();
      if (again) return again;
      if (promoId && promoOncePerUser) {
        const used = await db.prepare('SELECT order_id FROM promo_redemptions WHERE promo_id = ? AND phone = ?').bind(promoId, phone).first();
        if (used) throw new HttpError(409, `"${promoCode}" promo kodini allaqachon ishlatgansiz`);
      }
    }
    throw e;
  }

  await recordStatusEvent(db, id, 'received', createdAt);

  // Cashback is credited only when the order is completed (see orderStatus.ts)

  // Notifications run after the response is sent
  ctx.waitUntil(
    (async () => {
      try {
        await notifyCustomer(
          env,
          phone,
          `🎉 <b>Buyurtmangiz yuborildi!</b>\n\n` +
            `🆔 <b>Buyurtma:</b> #${escapeHtml(id)}\n` +
            `💵 <b>Jami to'lov:</b> ${formatSum(total)} so'm\n` +
            `📍 <b>Manzil:</b> ${escapeHtml(order.address || 'Buvayda markaz')}\n` +
            `⏱ <b>${deliveryType === 'pickup' ? 'Tayyor bo\'lish vaqti' : 'Yetkazish vaqti'}:</b> ${escapeHtml(order.eta)}\n\n` +
            `<i>Oshxona tasdiqlashi bilan sizga xabar beramiz.</i> 🍳`,
          id,
        );
      } catch (e) {
        console.error('Order telegram notification error:', e);
      }
      try {
        await notifyStaffBotNewOrder(env, order);
      } catch (e) {
        console.warn('Staff bot broadcast warning:', e);
      }
      if (env.ORDER_QUEUE) {
        await env.ORDER_QUEUE.send({ type: 'ORDER_CREATED', orderId: id, total, branchId: order.branchId, createdAt }).catch(e =>
          console.warn('[Queue dispatch warning]', e),
        );
      }
    })(),
  );

  const balance = userId ? await db.prepare('SELECT coins FROM users WHERE id = ?').bind(userId).first<any>() : null;
  return json({ success: true, order: { ...order, items }, orderId: id, ...(balance ? { coins: Number(balance.coins) || 0 } : {}) });
}

/** The customer removes their finished orders from their OWN list. Nothing is deleted. */
async function clearOrderHistory(request: Request, env: Env, session: Session | null): Promise<Response> {
  const db = env.DB;
  const fail = (status: number, uz: string, ru: string) => new HttpError(status, uz, undefined, { errorRu: ru });
  if (!session) throw fail(401, 'Qayta kiring', 'Войдите снова');
  if (session.kind !== 'user' || !session.phone) throw fail(403, "Faqat mijoz o'z tarixini tozalay oladi", 'Очистить историю может только клиент');
  if (
    !(await rateLimit(db, `clear-history-ip:${clientIp(request)}`, IP_FLOOD_LIMIT, 10 * 60_000)) ||
    !(await rateLimit(db, `clear-history:${session.subjectId}`, 10, 10 * 60_000))
  ) {
    throw fail(429, "Juda ko'p so'rov", 'Слишком много запросов');
  }
  const body = await readJson(request, 10_000);
  // Orders the app still shows as active stay, even if they finished on the server a moment ago
  const keepIds: string[] = (Array.isArray(body.keepIds) ? body.keepIds : [])
    .filter((v: unknown): v is string => typeof v === 'string' && ANY_ORDER_ID_RE.test(v))
    .slice(0, 50);
  const keep = keepIds.length > 0 ? ` AND id NOT IN (${keepIds.map(() => '?').join(',')})` : '';
  const res = await db
    .prepare(
      `UPDATE orders SET customer_hidden_at = ? WHERE (phone = ? OR customer_phone = ?) AND status IN ('completed', 'cancelled') AND customer_hidden_at IS NULL${keep}`,
    )
    .bind(Date.now(), session.phone, session.phone, ...keepIds)
    .run();
  return json({ success: true, hidden: res.meta?.changes || 0 });
}

/** The customer rates a completed order from the Mini App (the bot does the same with buttons). */
async function rateOrderApi(request: Request, env: Env, id: string, session: Session | null): Promise<Response> {
  const db = env.DB;
  const fail = (status: number, uz: string, ru: string, code?: string) => new HttpError(status, uz, code, { errorRu: ru });
  if (!session) throw fail(401, 'Qayta kiring', 'Войдите снова');
  if (session.kind !== 'user') throw fail(403, 'Faqat mijoz baholay oladi', 'Оценить может только клиент');
  if (
    !(await rateLimit(db, `rating-ip:${clientIp(request)}`, IP_FLOOD_LIMIT, 10 * 60_000)) ||
    !(await rateLimit(db, `rating:${session.subjectId}`, 20, 10 * 60_000))
  ) {
    throw fail(429, "Juda ko'p so'rov", 'Слишком много запросов');
  }
  const body = await readJson(request, 10_000);
  const stars = (value: unknown): number | undefined => {
    if (value === undefined) return undefined;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5) {
      throw fail(400, "Baho 1 dan 5 gacha butun son bo'lishi kerak", 'Оценка должна быть целым числом от 1 до 5');
    }
    return value;
  };
  const foodStars = stars(body.foodStars);
  const courierStars = stars(body.courierStars);
  if (body.comment !== undefined && typeof body.comment !== 'string') throw fail(400, "Izoh matn bo'lishi kerak", 'Комментарий должен быть текстом');
  const comment = String(body.comment ?? '').trim() || null;
  if (comment && comment.length > RATING_COMMENT_MAX) {
    throw fail(400, `Izoh ${RATING_COMMENT_MAX} belgidan oshmasligi kerak`, `Комментарий не длиннее ${RATING_COMMENT_MAX} символов`);
  }
  if (foodStars === undefined && courierStars === undefined && !comment) throw fail(400, 'Baho yuborilmadi', 'Оценка не отправлена');

  const order = await loadRatingOrder(db, id);
  if (!order) throw fail(404, 'Buyurtma topilmadi', 'Заказ не найден');
  if (!session.phone || !ownsOrder(order, session.phone)) throw fail(403, 'Bu buyurtma sizga tegishli emas', 'Это не ваш заказ');
  const notCompleted = () => fail(409, 'Buyurtma hali yakunlanmagan', 'Заказ ещё не завершён', 'NOT_COMPLETED');
  const needFood = () => fail(400, 'Avval taomni baholang', 'Сначала оцените блюдо');
  if (order.status !== 'completed') throw notCompleted();
  if (courierStars !== undefined && !canRateCourier(order)) throw fail(400, "Bu buyurtmada kuryerni baholab bo'lmaydi", 'В этом заказе нельзя оценить курьера');
  if (foodStars === undefined && !(await getRating(db, id))) throw needFood();

  const r = await saveRating(db, order, { foodStars, courierStars, comment, userId: session.subjectId, phone: session.phone, source: 'app' });
  if (!r.ok) throw r.reason === 'need_food' ? needFood() : notCompleted();
  return json({ success: true, rating: r.rating, canRateCourier: canRateCourier(order), alreadyRated: !r.stored });
}

/** The customer reports that a finished delivery never arrived. Nothing but the report is stored. */
async function reportNotReceivedApi(request: Request, env: Env, id: string, session: Session | null, ctx: ExecutionContext): Promise<Response> {
  const db = env.DB;
  const fail = (status: number, uz: string, ru: string, code?: string) => new HttpError(status, uz, code, { errorRu: ru });
  if (!session) throw fail(401, 'Qayta kiring', 'Войдите снова');
  if (session.kind !== 'user') throw fail(403, 'Faqat mijoz xabar bera oladi', 'Сообщить может только клиент');
  if (
    !(await rateLimit(db, `not-received-ip:${clientIp(request)}`, IP_FLOOD_LIMIT, 10 * 60_000)) ||
    !(await rateLimit(db, `not-received:${session.subjectId}`, 10, 10 * 60_000))
  ) {
    throw fail(429, "Juda ko'p so'rov", 'Слишком много запросов');
  }
  const order = await loadRatingOrder(db, id);
  if (!order) throw fail(404, 'Buyurtma topilmadi', 'Заказ не найден');
  if (!session.phone || !ownsOrder(order, session.phone)) throw fail(403, 'Bu buyurtma sizga tegishli emas', 'Это не ваш заказ');

  const result = await claimNotReceived(db, id);
  const refusals: Record<Exclude<ClaimNotReceivedResult, 'stored' | 'already'>, () => HttpError> = {
    pickup: () => fail(400, 'Bu olib ketiladigan buyurtma', 'Это заказ на самовывоз'),
    not_completed: () => fail(409, 'Buyurtma hali yakunlanmagan', 'Заказ ещё не завершён', 'NOT_COMPLETED'),
    confirmed_by_code: () =>
      fail(409, "Buyurtma siz aytgan kod bilan topshirilgan. Muammo bo'lsa, qo'ng'iroq qiling.", 'Заказ передан по вашему коду. Если есть проблема, позвоните нам.', 'CONFIRMED_BY_CODE'),
    expired: () => fail(409, "Xabar berish muddati (24 soat) o'tgan. Qo'ng'iroq qiling.", 'Срок обращения (24 часа) истёк. Позвоните нам.', 'NOT_RECEIVED_EXPIRED'),
  };
  if (result !== 'stored' && result !== 'already') throw refusals[result]();
  if (result === 'stored') {
    ctx.waitUntil(notifyAdminsAboutOrder(env, id, 'not_received').catch(e => console.error('Not received alert error:', e)));
  }
  return json({ success: true, alreadyReported: result === 'already' });
}

const CUSTOMER_CANCEL_WINDOW_MS = 30_000;

async function updateOrder(request: Request, env: Env, id: string, session: Session | null, ctx: ExecutionContext): Promise<Response> {
  const db = env.DB;
  const body = await readJson(request, 20_000);
  const order = await db
    .prepare('SELECT id, status, phone, customer_phone, branch_id, delivery_type, created_at, payment_method, courier_id FROM orders WHERE id = ?')
    .bind(id)
    .first<any>();
  if (!order) throw new HttpError(404, 'Buyurtma topilmadi');

  const isStaff = Boolean(session && STAFF_ROLES.includes(session.role));
  const status: string | undefined = body.status;
  if (status !== undefined && !(ORDER_STATUSES as readonly string[]).includes(status)) throw new HttpError(400, "Holat noto'g'ri");

  const extraSets: string[] = [];
  const extraBindings: unknown[] = [];

  if (isStaff) {
    const s = session!;
    if (s.role === 'restaurant' && s.branchId && order.branch_id && order.branch_id !== s.branchId) {
      throw new HttpError(403, 'Bu buyurtma boshqa filialga tegishli');
    }
    if (body.note !== undefined) { extraSets.push('note = ?'); extraBindings.push(str(body.note, 1000) || null); }
    if (s.role === 'courier') {
      // Couriers only move their own order through its statuses: no notes, no status-less edits
      if (!status || body.note !== undefined) throw new HttpError(403, "Kuryer faqat buyurtma holatini o'zgartira oladi");
    }
    if (s.role === 'admin') {
      if (body.address !== undefined) { extraSets.push('address = ?'); extraBindings.push(str(body.address, 300)); }
      if (body.eta !== undefined) { extraSets.push('eta = ?'); extraBindings.push(str(body.eta, 50)); }
      if (body.courierId !== undefined) {
        // Name and phone always come from the staff account, never from the request
        const cid = String(body.courierId ?? '').trim();
        if (!cid) {
          extraSets.push('courier_id = NULL', 'courier_name = NULL', 'courier_phone = NULL');
        } else {
          if (order.delivery_type === 'pickup') throw new HttpError(400, "Olib ketiladigan buyurtmaga kuryer biriktirib bo'lmaydi");
          const c = await db.prepare('SELECT id, role, name, phone, is_active FROM staff_accounts WHERE id = ?').bind(cid).first<any>();
          if (!c || c.role !== 'courier' || !c.is_active) throw new HttpError(400, 'Kuryer topilmadi yoki faol emas');
          extraSets.push('courier_id = ?', 'courier_name = ?', 'courier_phone = ?');
          extraBindings.push(c.id, c.name || null, c.phone || null);
          if (status === undefined || status === order.status) {
            // Another courier on an order already on the way: lateness counts from now. The code stays.
            // (SQLite reads the OLD courier_id on the right-hand side.)
            extraSets.push(
              "courier_taken_at = CASE WHEN status = 'delivering' AND COALESCE(courier_id, '') != ? THEN ? ELSE courier_taken_at END",
              "late_alerted_at = CASE WHEN status = 'delivering' AND COALESCE(courier_id, '') != ? THEN NULL ELSE late_alerted_at END",
            );
            extraBindings.push(c.id, Date.now(), c.id);
          }
        }
      }
    }
  } else {
    // Customers may only cancel their own order before the kitchen starts cooking.
    if (
      !(await rateLimit(db, `order-patch-ip:${clientIp(request)}`, IP_FLOOD_LIMIT, 10 * 60_000)) ||
      !(await rateLimit(db, `order-patch:${session?.subjectId || id}`, 10, 10 * 60_000))
    ) {
      throw new HttpError(429, "Juda ko'p so'rov");
    }
    const ownsBySession = session?.kind === 'user' && session.phone && [order.phone, order.customer_phone].map(normalizePhone).includes(session.phone);
    // Cancelling needs the logged-in owner: holding the order id alone is not enough.
    if (!session) throw new HttpError(401, 'Qayta kiring');
    if (!ownsBySession) throw new HttpError(403, "Bu buyurtma sizga tegishli emas");
    if (status !== 'cancelled' || Object.keys(body).some(k => !['status', 'cancelReason', 'cancelledBy'].includes(k))) {
      throw new HttpError(403, 'Mijoz faqat buyurtmani bekor qila oladi');
    }
    if (order.status !== 'cancelled') {
      if (order.status !== 'received') {
        throw new HttpError(409, "Oshxona buyurtmani qabul qilgan. Bekor qilish uchun oshxonaga qo'ng'iroq qiling.", 'KITCHEN_ACCEPTED');
      }
      if (Date.now() - Number(order.created_at) > CUSTOMER_CANCEL_WINDOW_MS + 5_000) {
        throw new HttpError(409, "Bekor qilish vaqti (30 soniya) tugadi. Oshxonaga qo'ng'iroq qiling.", 'CANCEL_WINDOW_EXPIRED');
      }
      if (order.payment_method !== 'cash') {
        throw new HttpError(409, "Onlayn to'langan buyurtmani bekor qilish uchun oshxonaga qo'ng'iroq qiling.", 'PAID_ONLINE');
      }
    }
    extraSets.push('cancel_reason = ?', 'cancelled_by = ?');
    extraBindings.push(str(body.cancelReason, 300) || null, 'customer');
  }

  if (isStaff && status) {
    // One conditional UPDATE decides who wins; the staff bot goes through the same function
    const s = session!;
    const r = await performStaffTransition(db, { role: s.role, branchId: s.branchId, staffId: s.subjectId }, id, status, {
      extraSets,
      extraBindings,
      cancelBy: s.role,
      cancelReason: str(body.cancelReason, 300) || null,
      // Only an admin who confirmed it in the panel may bring a cancelled order back
      allowReopen: s.role === 'admin' && body.reopen === true,
      loyalty: isLoyaltyEnabled(env),
      deliveryCode: s.role === 'courier' && (typeof body.deliveryCode === 'string' || typeof body.deliveryCode === 'number') ? String(body.deliveryCode) : undefined,
    });
    if (!r.ok) {
      if (r.event) ctx.waitUntil(notifyDeliveryCodeEvent(env, r.order, r.event).catch(e => console.error('Delivery code notify error:', e)));
      throw new HttpError(r.status, r.error, r.code, r.attemptsLeft !== undefined ? { attemptsLeft: r.attemptsLeft } : undefined);
    }
    if (r.changed && status !== r.order.status) {
      ctx.waitUntil(
        notifyOrderStatus(env, r.order, status, escapeHtml(str(body.cancelReason, 300))).catch(e => console.error('Order status telegram update error:', e)),
      );
      if (status === 'ready') ctx.waitUntil(notifyCouriersOrderReady(env, id).catch(e => console.error('Courier ready notify error:', e)));
      if (s.role === 'courier' && status === 'cancelled') {
        ctx.waitUntil(notifyAdminsAboutOrder(env, id, 'courier_cancelled').catch(e => console.error('Courier cancel alert error:', e)));
      }
    }
    return json({ success: true, id, status, ...(r.alreadyApplied ? { alreadyApplied: true } : {}) });
  }

  // Pressing the same button twice ("Yetkazildi", "Bekor qilish"...) is not an error and must
  // not notify anyone or move coins again.
  const onlyStatusFields = Object.keys(body).every(k => ['status', 'cancelReason', 'cancelledBy', 'id'].includes(k));
  if (status !== undefined && status === order.status && onlyStatusFields) {
    return json({ success: true, id, status, alreadyApplied: true });
  }

  const nextStatus = status ?? order.status;
  if (status || extraSets.length > 0) {
    // Conditional on the status we checked, so two staff can't race each other
    const changed = await applyOrderTransition(db, id, order.status, nextStatus, extraSets, extraBindings);
    if (!changed) {
      // A parallel request (double tap) already made the same change: report success, do nothing.
      const now = await db.prepare('SELECT status FROM orders WHERE id = ?').bind(id).first<any>();
      if (status && now?.status === status) return json({ success: true, id, status, alreadyApplied: true });
      throw new HttpError(409, "Buyurtma holati hozirgina o'zgardi. Sahifani yangilab, qayta urinib ko'ring.");
    }
  }

  if (!isStaff && status === 'cancelled' && order.status !== 'cancelled') {
    ctx.waitUntil(notifyStaffOrderCancelled(env, { id, branchId: order.branch_id }).catch(e => console.error('Cancel staff notify error:', e)));
  }

  if (status && status !== order.status) {
    const text = customerStatusText(escapeHtml(id), status, escapeHtml(str(body.cancelReason, 300)), order.delivery_type);
    const phone = order.customer_phone || order.phone;
    if (text && phone && isStaff) {
      ctx.waitUntil(notifyCustomer(env, phone, text, id).catch(e => console.error('Order status telegram update error:', e)));
    }
  }

  return json({ success: true, id, status: status ?? order.status });
}

async function autoDispatch(env: Env, ctx: ExecutionContext): Promise<Response> {
  const db = env.DB;
  const now = Date.now();
  // Only delivery orders the kitchen marked as ready and nobody has taken yet.
  const { results: candidateOrders } = await db
    .prepare(
      "SELECT id, branch_id, phone, customer_phone, delivery_type FROM orders WHERE status = 'ready' AND COALESCE(delivery_type, 'delivery') != 'pickup' AND (courier_id IS NULL OR courier_id = '') ORDER BY created_at ASC LIMIT 50",
    )
    .all<any>();
  const total = candidateOrders.length;
  if (total === 0) {
    return json({ success: true, assigned: 0, skipped: 0, reason: 'no_ready_orders', dispatchedCount: 0, assignments: [], totalActiveCouriers: 0 });
  }

  // Only couriers that really are online right now (fresh GPS, not offline) and still active accounts
  const { results: live } = await db
    .prepare(
      "SELECT l.courier_id, s.name, s.phone, l.lat, l.lng FROM courier_locations l JOIN staff_accounts s ON s.id = l.courier_id WHERE l.updated_at > ? AND l.status != 'offline' AND s.role = 'courier' AND s.is_active = 1",
    )
    .bind(now - 20 * 60_000)
    .all<any>();
  const pool = live.map(c => ({ courierId: c.courier_id as string, name: (c.name as string) || 'Kuryer', phone: (c.phone as string) || null, lat: Number(c.lat), lng: Number(c.lng) }));
  if (pool.length === 0) {
    return json({ success: true, assigned: 0, skipped: total, reason: 'no_live_couriers', dispatchedCount: 0, assignments: [], totalActiveCouriers: 0 });
  }

  // Start from the work each courier already carries
  const load = new Map<string, number>();
  const { results: busy } = await db
    .prepare("SELECT courier_id, COUNT(*) as n FROM orders WHERE status = 'delivering' AND courier_id IS NOT NULL GROUP BY courier_id")
    .all<any>();
  for (const b of busy) load.set(String(b.courier_id), Number(b.n) || 0);

  const assignments: { orderId: string; courierId: string; courierName: string; distanceKm: number }[] = [];
  for (const order of candidateOrders) {
    const branch = BRANCH_COORDS[order.branch_id] || BRANCH_COORDS['b-buv-markaz'];
    // Least-loaded courier first, then the closest one
    let best = pool[0];
    let bestScore = Infinity;
    let bestDist = 0;
    for (const c of pool) {
      const dist = haversineKm(branch.lat, branch.lng, c.lat, c.lng);
      const score = (load.get(c.courierId) || 0) * 1000 + dist;
      if (score < bestScore) {
        bestScore = score;
        best = c;
        bestDist = dist;
      }
    }
    // Same atomic claim a courier uses; the note column is never touched
    const claimed = await applyOrderTransition(
      db,
      order.id,
      'ready',
      'delivering',
      ['courier_id = ?', 'courier_name = ?', 'courier_phone = ?'],
      [best.courierId, best.name, best.phone],
      "AND (courier_id IS NULL OR courier_id = '')",
    );
    if (!claimed) continue;
    load.set(best.courierId, (load.get(best.courierId) || 0) + 1);
    assignments.push({ orderId: order.id, courierId: best.courierId, courierName: best.name, distanceKm: Number(bestDist.toFixed(2)) });
    ctx.waitUntil(notifyOrderStatus(env, order, 'delivering').catch(e => console.error('Dispatch customer notify error:', e)));
  }

  return json({
    success: true,
    assigned: assignments.length,
    skipped: total - assignments.length,
    reason: assignments.length === total ? 'ok' : 'partial',
    dispatchedCount: assignments.length,
    assignments,
    totalActiveCouriers: pool.length,
  });
}

/** Start of the current day in Asia/Tashkent (UTC+5, no DST) as a UTC timestamp. */
function tashkentDayStart(nowMs: number): number {
  const OFFSET = 5 * 3_600_000;
  return Math.floor((nowMs + OFFSET) / DAY_MS) * DAY_MS - OFFSET;
}

async function branchDayStats(db: D1Database, branchId: string): Promise<Response> {
  const start = tashkentDayStart(Date.now());
  const row = await db
    .prepare(
      `SELECT COUNT(*) as n, COALESCE(SUM(o.total), 0) as revenue,
              COALESCE(SUM(CASE WHEN o.payment_method = 'cash' THEN o.total ELSE 0 END), 0) as cash
         FROM orders o JOIN order_status_events e ON e.order_id = o.id AND e.status = 'completed'
        WHERE o.status = 'completed' AND o.branch_id = ? AND e.at >= ? AND e.at < ?`,
    )
    .bind(branchId, start, start + DAY_MS)
    .first<any>();
  return json(
    { todayCount: Number(row?.n) || 0, todayRevenue: Number(row?.revenue) || 0, todayCash: Number(row?.cash) || 0, dayStart: start, timezone: 'Asia/Tashkent' },
    200,
    { 'Cache-Control': 'no-store' },
  );
}

async function courierStats(db: D1Database, courierId: string): Promise<Response> {
  const start = tashkentDayStart(Date.now());
  const row = await db
    .prepare(
      `SELECT COUNT(*) as n, COALESCE(SUM(o.courier_payout), 0) as earned
         FROM orders o JOIN order_status_events e ON e.order_id = o.id AND e.status = 'completed'
        WHERE o.courier_id = ? AND o.status = 'completed' AND e.at >= ? AND e.at < ?`,
    )
    .bind(courierId, start, start + DAY_MS)
    .first<any>();
  return json(
    { todayCount: Number(row?.n) || 0, todayEarnings: Number(row?.earned) || 0, dayStart: start, timezone: 'Asia/Tashkent' },
    200,
    { 'Cache-Control': 'no-store' },
  );
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
