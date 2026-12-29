// =========================================================================
// ORDER STATUS RULES: who may set which status, allowed transitions, and the
// coin side effects (cashback on completion, refunds on cancellation).
// Used by both the HTTP API and the staff Telegram bot.
// =========================================================================

import { DELIVERY_CODE_MAX_TRIES, checkDeliveryCode, cleanDeliveryCode, codeLockedFailure, deliverySets } from './delivery';

export const ORDER_STATUSES = ['received', 'cooking', 'ready', 'delivering', 'completed', 'cancelled'] as const;

/** Which order statuses each staff role may set. */
export const STAFF_STATUS_PERMISSIONS: Record<string, string[]> = {
  admin: ['received', 'cooking', 'ready', 'delivering', 'completed', 'cancelled'],
  restaurant: ['cooking', 'ready', 'completed', 'cancelled'],
  courier: ['delivering', 'completed', 'cancelled'],
};

/** Allowed status transitions for non-admin staff. Finished orders can't be changed. */
const TRANSITIONS: Record<string, string[]> = {
  received: ['cooking', 'ready', 'delivering', 'cancelled'],
  cooking: ['ready', 'delivering', 'completed', 'cancelled'],
  ready: ['delivering', 'completed', 'cancelled'],
  delivering: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

/** Uzbek status names shown to staff in error messages. */
export const STATUS_LABEL_UZ: Record<string, string> = {
  received: 'Yangi',
  cooking: 'Tayyorlanmoqda',
  ready: 'Tayyor',
  delivering: "Yo'lda",
  completed: 'Yakunlangan',
  cancelled: 'Bekor qilingan',
};
const statusLabel = (s: string) => STATUS_LABEL_UZ[s] || s;

export interface OrderForTransition {
  id: string;
  status: string;
  branch_id: string | null;
  delivery_type: string | null;
  courier_id?: string | null;
}

export interface StaffActor {
  role: string;
  branchId: string | null;
  /** staff_accounts.id (session subject); needed to tell couriers apart. */
  staffId?: string | null;
}

export interface TransitionDenial {
  status: 403 | 409;
  message: string;
}

/** Same as checkStaffTransition but also says which HTTP status the refusal deserves. null = allowed. */
export function staffTransitionDenial(actor: StaffActor, order: OrderForTransition, next: string): TransitionDenial | null {
  const deny = (message: string, status: 403 | 409 = 403): TransitionDenial => ({ status, message });
  if (!(STAFF_STATUS_PERMISSIONS[actor.role] || []).includes(next)) return deny("Bu holatni o'rnatishga ruxsatingiz yo'q");
  // Pickup orders are never handed to a courier
  if (next === 'delivering' && order.delivery_type === 'pickup') return deny("Olib ketiladigan buyurtmani yo'lga chiqarib bo'lmaydi");
  if (actor.role === 'admin') return null;

  if (actor.role === 'restaurant' && actor.branchId && order.branch_id && order.branch_id !== actor.branchId) {
    return deny('Bu buyurtma boshqa filialga tegishli');
  }
  const ownerId = order.courier_id || null;
  const isMine = Boolean(actor.staffId) && ownerId === actor.staffId;
  if (next === order.status) {
    // Repeating a courier's own step is harmless; somebody else's is not
    if (actor.role === 'courier') {
      if (next === 'delivering' && !isMine) return deny('Buyurtmani boshqa kuryer oldi', 409);
      if (next !== 'delivering' && ownerId && !isMine) return deny('Bu buyurtma boshqa kuryerga tegishli');
    }
    return null; // no-op
  }
  if (!(TRANSITIONS[order.status] || []).includes(next)) {
    return deny(`Buyurtmani "${statusLabel(order.status)}" holatidan "${statusLabel(next)}" holatiga o'tkazib bo'lmaydi`);
  }
  const isPickup = order.delivery_type === 'pickup';
  if (actor.role === 'restaurant' && next === 'completed' && !isPickup) {
    return deny("Oshxona faqat olib ketiladigan buyurtmani yakunlay oladi");
  }
  if (actor.role === 'courier') {
    if (next === 'delivering') {
      // Only a ready order can be taken (received/cooking cannot)
      if (order.status !== 'ready') return deny('Buyurtma hali tayyor emas');
      if (ownerId && !isMine) return deny('Buyurtmani boshqa kuryer oldi', 409);
      return null;
    }
    // completed / cancelled: only the courier's own delivering order (legacy rows without courier_id allowed)
    if (order.status !== 'delivering') {
      return deny(next === 'completed' ? "Avval buyurtmani qabul qilib, yo'lga chiqing" : "Kuryer faqat o'zi olgan buyurtmani bekor qila oladi");
    }
    if (ownerId && !isMine) return deny('Bu buyurtma boshqa kuryerga tegishli');
  }
  return null;
}

/** Returns an error message (Uzbek) when the actor may not move the order to `next`, otherwise null. */
export function checkStaffTransition(actor: StaffActor, order: OrderForTransition, next: string): string | null {
  return staffTransitionDenial(actor, order, next)?.message ?? null;
}

/** SQL condition on an `orders` row: the customer's own list shows it. */
export const CUSTOMER_VISIBLE_SQL = "(customer_hidden_at IS NULL OR status NOT IN ('completed', 'cancelled'))";

let orderColumnsReady = false;

/** Adds the coin bookkeeping columns to `orders` / `promo_codes` if they are missing (once per isolate). */
export async function ensureOrderColumns(db: D1Database): Promise<void> {
  if (orderColumnsReady) return;
  const have = async (table: string) => {
    const { results } = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
    return new Set((results || []).map(r => r.name));
  };
  const orderCols = await have('orders');
  const wanted: [string, string][] = [
    ['user_id', 'TEXT'],
    ['coins_used', 'INTEGER DEFAULT 0'],
    ['cashback_amount', 'INTEGER DEFAULT 0'],
    ['coins_refunded', 'INTEGER DEFAULT 0'],
    ['client_request_id', 'TEXT'], // also added by migrations/0003_idempotency.sql
    ['delivery_lat', 'REAL'],
    ['delivery_lng', 'REAL'],
    // Courier who took the order (also migrations/0005_order_courier.sql); NULL on older orders
    ['courier_id', 'TEXT'],
    ['courier_name', 'TEXT'],
    ['courier_phone', 'TEXT'],
    ['courier_payout', 'INTEGER'],
    // Reopen support (also migrations/0006_order_reopen.sql): which promo code this order gave back,
    // and a one-shot token that ties the statements of one status change together
    ['promo_id', 'TEXT'],
    ['promo_released', 'INTEGER DEFAULT 0'],
    ['transition_token', 'TEXT'],
    // Customer cleared this finished order from their own list (also migrations/0010_order_history_clear.sql)
    ['customer_hidden_at', 'INTEGER'],
    // Delivery code, lateness alert, "not received" (also migrations/0011_delivery_code.sql)
    ['delivery_code', 'TEXT'],
    ['delivery_code_tries', 'INTEGER DEFAULT 0'],
    ['courier_taken_at', 'INTEGER'],
    ['late_alerted_at', 'INTEGER'],
    ['delivery_confirmed_by', 'TEXT'],
    ['delivered_at', 'INTEGER'],
    ['not_received_at', 'INTEGER'],
  ];
  for (const [name, type] of wanted) {
    if (!orderCols.has(name)) await db.prepare(`ALTER TABLE orders ADD COLUMN ${name} ${type}`).run().catch(() => {});
  }
  await db
    .prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_client_request_id ON orders(client_request_id) WHERE client_request_id IS NOT NULL')
    .run()
    .catch(() => {});
  // Same schema as schema_update.sql: staff order lists check payments (EXISTS), so it must exist
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        amount INTEGER NOT NULL,
        status TEXT NOT NULL,
        transaction_id TEXT,
        card_pan TEXT,
        created_at INTEGER NOT NULL,
        paid_at INTEGER
      )`,
    )
    .run()
    .catch(() => {});
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id)').run().catch(() => {});
  await db
    .prepare('CREATE TABLE IF NOT EXISTS order_status_events (order_id TEXT NOT NULL, status TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (order_id, status))')
    .run()
    .catch(() => {});
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS telegram_updates (bot TEXT NOT NULL, update_id INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (bot, update_id))',
    )
    .run()
    .catch(() => {});
  // Same schema as schema_v3.sql: cancelling / reopening an order updates it inside one batch, so it must exist
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS promo_codes (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  discount_type TEXT NOT NULL,
  discount_value INTEGER NOT NULL,
  min_order_amount INTEGER DEFAULT 0,
  max_uses INTEGER DEFAULT 500,
  used_count INTEGER DEFAULT 0,
  is_active INTEGER DEFAULT 1,
  description_uz TEXT,
  created_at TEXT NOT NULL
)`,
    )
    .run()
    .catch(() => {});
  const promoCols = await have('promo_codes');
  if (promoCols.size > 0 && !promoCols.has('once_per_user')) {
    await db.prepare('ALTER TABLE promo_codes ADD COLUMN once_per_user INTEGER DEFAULT 0').run().catch(() => {});
    // Welcome codes are meant for one use per customer
    await db
      .prepare("UPDATE promo_codes SET once_per_user = 1 WHERE UPPER(code) LIKE 'WELCOME%' OR LOWER(description_uz) LIKE '%yangi mijoz%'")
      .run()
      .catch(() => {});
  }
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS promo_redemptions (
        promo_id TEXT NOT NULL,
        phone TEXT NOT NULL,
        order_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (promo_id, phone)
      )`,
    )
    .run();
  // Same schema as migrations/0008_order_ratings.sql
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS order_ratings (
        order_id TEXT PRIMARY KEY,
        user_id TEXT,
        phone TEXT,
        branch_id TEXT,
        courier_id TEXT,
        food_stars INTEGER NOT NULL CHECK (food_stars BETWEEN 1 AND 5),
        courier_stars INTEGER CHECK (courier_stars BETWEEN 1 AND 5),
        comment TEXT,
        source TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
    )
    .run()
    .catch(() => {});
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_order_ratings_courier ON order_ratings(courier_id)').run().catch(() => {});
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_order_ratings_branch ON order_ratings(branch_id)').run().catch(() => {});
  await db
    .prepare('CREATE TABLE IF NOT EXISTS rating_surveys (order_id TEXT PRIMARY KEY, sent_at INTEGER NOT NULL)')
    .run()
    .catch(() => {});
  orderColumnsReady = true;
}

/**
 * Moves an order to `next` only if it is still in `expectedStatus` (no lost updates),
 * then applies coin side effects. Returns false if someone else changed it first.
 */
export async function applyOrderTransition(
  db: D1Database,
  orderId: string,
  expectedStatus: string,
  next: string,
  extraSets: string[] = [],
  extraBindings: unknown[] = [],
  /** Extra WHERE conditions (e.g. "AND courier_id IS NULL") evaluated in the same atomic UPDATE. */
  guardSql = '',
  guardBindings: unknown[] = [],
  /** LOYALTY_ENABLED: false = no new cashback. Refunds on cancel / reopen don't depend on it. */
  loyalty = false,
): Promise<boolean> {
  // Reopening has its own all-or-nothing function (performStaffTransition calls it)
  if (expectedStatus === 'cancelled' && next !== 'cancelled') return false;
  if (next === 'cancelled' && expectedStatus !== 'cancelled') {
    return cancelWithRelease(db, orderId, expectedStatus, extraSets, extraBindings, guardSql, guardBindings);
  }
  const sets = ['status = ?', ...extraSets];
  const bindings = [next, ...extraBindings];
  if (next !== expectedStatus) {
    // A real status change brings the order back into the customer's list
    sets.push('customer_hidden_at = NULL');
    const delivery = deliverySets(next);
    sets.push(...delivery.sets);
    bindings.push(...delivery.bindings);
  }
  const res = await db
    .prepare(`UPDATE orders SET ${sets.join(', ')} WHERE id = ? AND status = ? ${guardSql}`)
    .bind(...bindings, orderId, expectedStatus, ...guardBindings)
    .run();
  if (!res.meta?.changes) return false;
  if (next !== expectedStatus) {
    await recordStatusEvent(db, orderId, next);
    await applyCoinEffects(db, orderId, next, loyalty);
  }
  return true;
}

/**
 * Cancelling in ONE batch (D1 runs a batch as one transaction): the status change, the promo code coming
 * back, the coin refund and the cashback take-back all happen together or not at all. Every statement after
 * the first only acts on the row that carries this call's token, so a lost race changes nothing.
 * All cancel paths (customer, kitchen, courier, admin, bot) end up here.
 */
async function cancelWithRelease(
  db: D1Database,
  orderId: string,
  expectedStatus: string,
  extraSets: string[],
  extraBindings: unknown[],
  guardSql: string,
  guardBindings: unknown[],
): Promise<boolean> {
  const T = crypto.randomUUID();
  const sets = ["status = 'cancelled'", 'transition_token = ?', 'customer_hidden_at = NULL', ...extraSets, ...deliverySets('cancelled').sets];
  const res = await db.batch([
    db
      .prepare(`UPDATE orders SET ${sets.join(', ')} WHERE id = ? AND status = ? ${guardSql}`)
      .bind(T, ...extraBindings, orderId, expectedStatus, ...guardBindings),
    // the promo code goes back (once-per-customer codes only: they are the ones that have a redemption row)
    db
      .prepare(
        'UPDATE promo_codes SET used_count = MAX(0, COALESCE(used_count, 0) - 1) WHERE id IN (SELECT r.promo_id FROM promo_redemptions r JOIN orders o ON o.id = r.order_id WHERE o.id = ? AND o.transition_token = ?)',
      )
      .bind(orderId, T),
    // remember which code was given back, so a reopen can take it again
    db
      .prepare(
        'UPDATE orders SET promo_released = 1, promo_id = (SELECT promo_id FROM promo_redemptions WHERE order_id = ?) WHERE id = ? AND transition_token = ? AND EXISTS (SELECT 1 FROM promo_redemptions WHERE order_id = ?)',
      )
      .bind(orderId, orderId, T, orderId),
    db
      .prepare('DELETE FROM promo_redemptions WHERE order_id = ? AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND transition_token = ?)')
      .bind(orderId, orderId, T),
    // coins spent come back (once), paid cashback is taken back
    db
      .prepare(
        'UPDATE users SET coins = MAX(0, coins + (SELECT (CASE WHEN COALESCE(coins_refunded, 0) = 0 THEN COALESCE(coins_used, 0) ELSE 0 END) - COALESCE(cashback_amount, 0) FROM orders WHERE id = ?)) WHERE id = (SELECT user_id FROM orders WHERE id = ? AND transition_token = ?)',
      )
      .bind(orderId, orderId, T),
    db
      .prepare(
        'UPDATE orders SET cashback_amount = 0, transition_token = NULL, coins_refunded = CASE WHEN user_id IS NOT NULL AND COALESCE(coins_used, 0) > 0 THEN 1 ELSE coins_refunded END WHERE id = ? AND transition_token = ?',
      )
      .bind(orderId, T),
  ]);
  if (!res[0]?.meta?.changes) return false;
  await recordStatusEvent(db, orderId, 'cancelled');
  return true;
}

export type ReopenResult = { ok: true; alreadyApplied?: boolean } | { ok: false; error: string };

/**
 * Brings a cancelled order back to `next`, all or nothing: if the promo code or the coins can't be taken
 * again, nothing changes and the reason is returned. One batch; every statement after the first acts only on
 * the row carrying this call's token.
 */
export async function reopenCancelledOrder(
  db: D1Database,
  orderId: string,
  next: string,
  extraSets: string[] = [],
  extraBindings: unknown[] = [],
  loyalty = false,
): Promise<ReopenResult> {
  const T = crypto.randomUUID();
  const now = Date.now();
  const delivery = deliverySets(next);
  const sets = ['status = ?', 'transition_token = ?', 'cancel_reason = NULL', 'cancelled_by = NULL', 'customer_hidden_at = NULL', ...extraSets, ...delivery.sets];
  const res = await db.batch([
    db
      .prepare(
        `UPDATE orders SET ${sets.join(', ')} WHERE id = ? AND status = 'cancelled'
 AND (COALESCE(coins_refunded, 0) = 0 OR COALESCE(coins_used, 0) = 0
   OR EXISTS (SELECT 1 FROM users u WHERE u.id = orders.user_id AND u.coins >= orders.coins_used))
 AND (COALESCE(promo_released, 0) = 0 OR (
   EXISTS (SELECT 1 FROM promo_codes p WHERE p.id = orders.promo_id AND p.is_active = 1
           AND (COALESCE(p.max_uses, 0) = 0 OR COALESCE(p.used_count, 0) < p.max_uses))
   AND NOT EXISTS (SELECT 1 FROM promo_redemptions r WHERE r.promo_id = orders.promo_id AND r.phone = orders.phone)))
 AND NOT (promo_id IS NULL AND COALESCE(discount, 0) > COALESCE(coins_used, 0)
          AND NOT EXISTS (SELECT 1 FROM promo_redemptions r WHERE r.order_id = orders.id))`,
      )
      .bind(next, T, ...extraBindings, ...delivery.bindings, orderId),
    db
      .prepare(
        'UPDATE users SET coins = coins - (SELECT COALESCE(coins_used, 0) FROM orders WHERE id = ?) WHERE id = (SELECT user_id FROM orders WHERE id = ? AND transition_token = ? AND COALESCE(coins_refunded, 0) = 1 AND COALESCE(coins_used, 0) > 0)',
      )
      .bind(orderId, orderId, T),
    db
      .prepare(
        'INSERT INTO promo_redemptions (promo_id, phone, order_id, created_at) SELECT promo_id, phone, id, ? FROM orders WHERE id = ? AND transition_token = ? AND promo_released = 1',
      )
      .bind(now, orderId, T),
    db
      .prepare(
        'UPDATE promo_codes SET used_count = COALESCE(used_count, 0) + 1 WHERE id = (SELECT promo_id FROM orders WHERE id = ? AND transition_token = ? AND promo_released = 1)',
      )
      .bind(orderId, T),
    // the old "cancelled"/"completed" times must go: recording keeps the FIRST time and would leave stale ones
    db
      .prepare(
        "DELETE FROM order_status_events WHERE order_id = ? AND status IN ('cancelled', 'completed') AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND transition_token = ?)",
      )
      .bind(orderId, orderId, T),
    db
      .prepare('UPDATE orders SET coins_refunded = 0, promo_released = 0, transition_token = NULL WHERE id = ? AND transition_token = ?')
      .bind(orderId, T),
  ]);
  if (res[0]?.meta?.changes) {
    await recordStatusEvent(db, orderId, next);
    // cancelled -> completed: the cashback is paid now (the coins were taken first)
    if (next === 'completed') await applyCoinEffects(db, orderId, next, loyalty);
    return { ok: true };
  }
  // Nothing changed: say why
  const o = await db
    .prepare('SELECT status, phone, promo_id, promo_released, discount, coins_used, coins_refunded, user_id FROM orders WHERE id = ?')
    .bind(orderId)
    .first<any>();
  if (!o) return { ok: false, error: 'Buyurtma topilmadi' };
  if (o.status === next) return { ok: true, alreadyApplied: true };
  if (o.status !== 'cancelled') return { ok: false, error: "Buyurtma holati hozirgina o'zgardi. Sahifani yangilab, qayta urinib ko'ring." };
  const prefix = 'Qayta faollashtirib bo\'lmaydi: ';
  if (!o.promo_id && Number(o.discount) > (Number(o.coins_used) || 0) && !Number(o.promo_released)) {
    const red = await db.prepare('SELECT 1 AS x FROM promo_redemptions WHERE order_id = ?').bind(orderId).first();
    if (!red) return { ok: false, error: prefix + "eski buyurtmaning promokodi aniqlanmadi. Yangi buyurtma oching." };
  }
  if (Number(o.promo_released)) {
    const taken = await db.prepare('SELECT 1 AS x FROM promo_redemptions WHERE promo_id = ? AND phone = ?').bind(o.promo_id, o.phone).first();
    if (taken) return { ok: false, error: prefix + 'mijoz promokodni boshqa buyurtmada ishlatgan. Yangi buyurtma oching.' };
    const p = await db.prepare('SELECT is_active, max_uses, used_count FROM promo_codes WHERE id = ?').bind(o.promo_id).first<any>();
    if (!p || !Number(p.is_active)) return { ok: false, error: prefix + 'promokod faol emas.' };
    if (Number(p.max_uses) > 0 && Number(p.used_count) >= Number(p.max_uses)) return { ok: false, error: prefix + 'promokod limiti tugagan.' };
  }
  if (Number(o.coins_refunded) && Number(o.coins_used) > 0) {
    const u = await db.prepare('SELECT coins FROM users WHERE id = ?').bind(o.user_id).first<any>();
    const have = Number(u?.coins) || 0;
    if (have < Number(o.coins_used)) return { ok: false, error: prefix + `mijozda J-Coin yetarli emas (kerak: ${o.coins_used}, bor: ${have}).` };
  }
  return { ok: false, error: "Buyurtma holati hozirgina o'zgardi. Sahifani yangilab, qayta urinib ko'ring." };
}

export type StaffTransitionResult =
  | { ok: true; changed: boolean; alreadyApplied: boolean; order: any }
  | { ok: false; status: number; error: string; code?: string; attemptsLeft?: number; event?: 'code_created' | 'code_locked'; order?: any };

// Never add delivery_code here: the row is handed back to callers
const TRANSITION_ROW_SQL =
  'SELECT id, status, phone, customer_phone, branch_id, delivery_type, courier_id, payment_method, created_at FROM orders WHERE id = ?';

async function courierPayoutSetting(db: D1Database): Promise<number> {
  const row = await db
    .prepare("SELECT courier_payout_per_order as p FROM app_settings WHERE id = 'global'")
    .first<{ p: number }>()
    .catch(() => null);
  const p = Math.round(Number(row?.p));
  return Number.isFinite(p) && p >= 0 ? p : 15000;
}

/**
 * The single entry point for a staff member changing an order's status (HTTP API and staff bot).
 * Checks the rules, then writes status + courier fields in ONE conditional UPDATE so two couriers
 * pressing "take" at the same time cannot both win. `order` in the result is the row before the change.
 */
export async function performStaffTransition(
  db: D1Database,
  actor: StaffActor,
  orderId: string,
  next: string,
  opts: {
    extraSets?: string[];
    extraBindings?: unknown[];
    /** Written only when the status really changes to 'cancelled' (a repeated cancel must not rewrite who/why). */
    cancelBy?: string;
    cancelReason?: string | null;
    /** Admin confirmed bringing a cancelled order back (never set by the bot or the kitchen). */
    allowReopen?: boolean;
    /** LOYALTY_ENABLED; required so no caller can forget it. */
    loyalty: boolean;
    /** What a courier typed to complete a delivery. Staff other than couriers need none. */
    deliveryCode?: string;
  },
): Promise<StaffTransitionResult> {
  const extraSets = [...(opts.extraSets || [])];
  const extraBindings = [...(opts.extraBindings || [])];
  const order = await db.prepare(TRANSITION_ROW_SQL).bind(orderId).first<any>();
  if (!order) return { ok: false, status: 404, error: 'Buyurtma topilmadi' };
  const denial = staffTransitionDenial(actor, order, next);
  if (denial) return { ok: false, status: denial.status, error: denial.message };
  if (next === order.status && extraSets.length === 0) return { ok: true, changed: false, alreadyApplied: true, order };
  const changing = next !== order.status;
  if (changing && order.status === 'cancelled' && !opts.allowReopen) {
    return { ok: false, status: 409, error: 'Buyurtma bekor qilingan. Qayta faollashtirish uchun admin panelda tasdiqlang.' };
  }
  // A courier completes only with the customer's code
  const courierCompletes = changing && next === 'completed' && actor.role === 'courier';
  const typedCode = cleanDeliveryCode(opts.deliveryCode);
  if (courierCompletes) {
    const refused = await checkDeliveryCode(db, orderId, actor.staffId ?? '', typedCode);
    if (refused) return { ok: false, ...refused, order };
  }
  if (changing && next === 'cancelled') {
    if (opts.cancelReason !== undefined) {
      extraSets.push('cancel_reason = ?');
      extraBindings.push(opts.cancelReason);
    }
    if (opts.cancelBy) {
      extraSets.push('cancelled_by = ?');
      extraBindings.push(opts.cancelBy);
    }
  }
  // Sending a taken or finished order back frees it, unless the same request assigns a courier.
  // Moving forward (received -> cooking -> ready) keeps a courier who was assigned in advance.
  if (changing && actor.role === 'admin' && ['delivering', 'completed', 'cancelled'].includes(order.status) && ['received', 'cooking', 'ready'].includes(next) && !extraSets.some(s => s.startsWith('courier_id'))) {
    extraSets.push('courier_id = NULL', 'courier_name = NULL', 'courier_phone = NULL', 'courier_payout = NULL');
  }

  let guardSql = '';
  const guardBindings: unknown[] = [];
  let me: { name: string | null; phone: string | null } | null = null;
  if (actor.role === 'courier' && actor.staffId) {
    me = await db.prepare('SELECT name, phone FROM staff_accounts WHERE id = ?').bind(actor.staffId).first<any>();
  }
  if (actor.role === 'courier' && actor.staffId && next !== order.status) {
    if (next === 'delivering') {
      // Taking an order: status + courier in one UPDATE, only while nobody has it
      extraSets.push('courier_id = ?', 'courier_name = ?', 'courier_phone = ?');
      extraBindings.push(actor.staffId, me?.name || null, me?.phone || null);
      // free, or already assigned to me (admin assigned this courier before the order was ready)
      guardSql = "AND (courier_id IS NULL OR courier_id = '' OR courier_id = ?)";
      guardBindings.push(actor.staffId);
    } else {
      // Finishing / cancelling: only my own order (legacy rows without courier become mine)
      extraSets.push('courier_id = COALESCE(courier_id, ?)', 'courier_name = COALESCE(courier_name, ?)', 'courier_phone = COALESCE(courier_phone, ?)');
      extraBindings.push(actor.staffId, me?.name || null, me?.phone || null);
      guardSql = "AND (courier_id IS NULL OR courier_id = '' OR courier_id = ?)";
      guardBindings.push(actor.staffId);
    }
  }
  if (courierCompletes) {
    // Evaluated in the completing UPDATE itself; a missing code never matches
    guardSql += ` AND delivery_code = ? AND COALESCE(delivery_code_tries, 0) < ${DELIVERY_CODE_MAX_TRIES}`;
    guardBindings.push(typedCode);
  }
  if (next === 'completed' && next !== order.status) {
    if (order.delivery_type !== 'pickup') {
      extraSets.push('delivery_confirmed_by = ?');
      extraBindings.push(actor.role === 'courier' ? 'code' : 'admin');
    }
    // Freeze today's payout rate on the order so a later rate change doesn't rewrite old earnings
    const payout = await courierPayoutSetting(db);
    if (actor.role === 'courier') {
      extraSets.push('courier_payout = COALESCE(courier_payout, ?)');
    } else {
      extraSets.push('courier_payout = CASE WHEN courier_id IS NOT NULL AND courier_payout IS NULL THEN ? ELSE courier_payout END');
    }
    extraBindings.push(payout);
  }

  if (changing && order.status === 'cancelled') {
    const rr = await reopenCancelledOrder(db, orderId, next, extraSets, extraBindings, opts.loyalty);
    if (rr.ok) return { ok: true, changed: !rr.alreadyApplied, alreadyApplied: Boolean(rr.alreadyApplied), order };
    return { ok: false, status: 409, error: rr.error };
  }

  const changed = await applyOrderTransition(db, orderId, order.status, next, extraSets, extraBindings, guardSql, guardBindings, opts.loyalty);
  if (changed) return { ok: true, changed: true, alreadyApplied: false, order };

  // Lost a race (or a double tap): look again and apply the same rules to what is there now
  const now = await db.prepare(TRANSITION_ROW_SQL).bind(orderId).first<any>();
  if (!now) return { ok: false, status: 404, error: 'Buyurtma topilmadi' };
  const denial2 = staffTransitionDenial(actor, now, next);
  if (denial2) return { ok: false, status: denial2.status, error: denial2.message };
  if (now.status === next) return { ok: true, changed: false, alreadyApplied: true, order: now };
  if (courierCompletes && now.status === 'delivering') {
    // Parallel wrong tries may have locked the order meanwhile (the request that did it sends the alert)
    const row = await db.prepare('SELECT delivery_code_tries AS n FROM orders WHERE id = ?').bind(orderId).first<{ n: number | null }>();
    if (Number(row?.n) >= DELIVERY_CODE_MAX_TRIES) return { ok: false, ...codeLockedFailure(), order: now };
  }
  return { ok: false, status: 409, error: "Buyurtma holati hozirgina o'zgardi. Sahifani yangilab, qayta urinib ko'ring." };
}

/** Stores the first time an order reached `status` (used by the customer tracking timeline). */
export async function recordStatusEvent(db: D1Database, orderId: string, status: string, at: number = Date.now()): Promise<void> {
  await db
    .prepare('INSERT OR IGNORE INTO order_status_events (order_id, status, at) VALUES (?, ?, ?)')
    .bind(orderId, status, at)
    .run()
    .catch(() => {});
}

async function cashbackPercent(db: D1Database): Promise<number> {
  const row = await db
    .prepare("SELECT cashback_percent as p FROM app_settings WHERE id = 'global'")
    .first<{ p: number }>()
    .catch(() => null);
  const p = Number(row?.p);
  return Number.isFinite(p) && p >= 0 && p <= 100 ? p : 5;
}

async function applyCoinEffects(db: D1Database, orderId: string, next: string, loyalty: boolean): Promise<void> {
  if (!loyalty) return;
  const o = await db
    .prepare('SELECT user_id, subtotal, discount, delivery_fee, coins_used, cashback_amount, coins_refunded FROM orders WHERE id = ?')
    .bind(orderId)
    .first<any>();
  if (!o?.user_id) return; // legacy orders (cashback was already paid at creation) and staff-created orders

  if (next === 'completed' && !Number(o.cashback_amount)) {
    // Cashback on the food only, after promo/coin discounts (no delivery fee, no tip).
    // The Mini App shows the same formula (cashbackFor in src/utils/format.ts).
    const base = Math.max(0, Number(o.subtotal) - Number(o.discount));
    const cashback = Math.round((base * (await cashbackPercent(db))) / 100);
    if (cashback > 0) {
      const r = await db
        .prepare("UPDATE orders SET cashback_amount = ? WHERE id = ? AND status = 'completed' AND COALESCE(cashback_amount, 0) = 0")
        .bind(cashback, orderId)
        .run();
      if (r.meta?.changes) await db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').bind(cashback, o.user_id).run();
    }
  }
}

/**
 * Telegram re-sends an update when the webhook was slow or failed. Returns true the first
 * time an update id is seen for a bot, false for a retry (which must be ignored).
 */
export async function claimTelegramUpdate(db: D1Database, bot: 'customer' | 'staff', updateId: unknown): Promise<boolean> {
  const id = Number(updateId);
  if (!Number.isSafeInteger(id)) return true;
  try {
    const r = await db
      .prepare('INSERT OR IGNORE INTO telegram_updates (bot, update_id, created_at) VALUES (?, ?, ?)')
      .bind(bot, id, Date.now())
      .run();
    if (!r.meta?.changes) return false;
    // Cheap pruning: about one update in 50 removes rows older than 2 days
    if (id % 50 === 0) {
      await db.prepare('DELETE FROM telegram_updates WHERE created_at < ?').bind(Date.now() - 2 * 86_400_000).run();
    }
  } catch (e) {
    console.warn('telegram_updates dedupe unavailable:', e);
  }
  return true;
}

/** Message the customer gets in the bot when their order moves to `status` (HTML, id escaped by the caller). */
export function customerStatusText(safeId: string, status: string, safeReason = '', deliveryType = 'delivery'): string | null {
  const pickup = deliveryType === 'pickup';
  const texts: Record<string, string> = {
    cooking: `🍳 <b>Oshxona buyurtmangizni (#${safeId}) tayyorlashni boshladi!</b>\n\nOshpazlarimiz taomingizni mehr bilan tayyorlamoqda.`,
    ready: pickup
      ? `🤝 <b>Buyurtmangiz (#${safeId}) tayyor!</b>\n\nTaomlar qadoqlandi, oshxonadan olib ketishingiz mumkin.`
      : `🤝 <b>Buyurtmangiz (#${safeId}) tayyor!</b>\n\nTaomlar qadoqlandi va kuryerga topshiriladi.`,
    delivering: pickup ? '' : `🛵 <b>Kuryer yo'lga chiqdi! (#${safeId})</b>\n\nKuryer manzilingiz tomon kelmoqda. Tez orada sizda bo'ladi!`,
    completed: pickup
      ? `✅ <b>Buyurtmangiz (#${safeId}) topshirildi!</b>\n\nYoqimli ishtaha! JanGO'ni tanlaganingiz uchun rahmat! 😋`
      : `✅ <b>Buyurtmangiz (#${safeId}) yetkazildi!</b>\n\nYoqimli ishtaha! JanGO'ni tanlaganingiz uchun rahmat! 😋`,
    cancelled: `❌ <b>Buyurtmangiz (#${safeId}) bekor qilindi.</b>\n\nSabab: ${safeReason || "ko'rsatilmagan"}`,
  };
  return texts[status] || null; // pickup has no "delivering" text (empty string is falsy)
}
