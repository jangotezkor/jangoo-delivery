// =========================================================================
// ORDER STATUS RULES: who may set which status, allowed transitions, and the
// coin side effects (cashback on completion, refunds on cancellation).
// Used by both the HTTP API and the staff Telegram bot.
// =========================================================================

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

export interface OrderForTransition {
  id: string;
  status: string;
  branch_id: string | null;
  delivery_type: string | null;
}

export interface StaffActor {
  role: string;
  branchId: string | null;
}

/** Returns an error message (Uzbek) when the actor may not move the order to `next`, otherwise null. */
export function checkStaffTransition(actor: StaffActor, order: OrderForTransition, next: string): string | null {
  if (!(STAFF_STATUS_PERMISSIONS[actor.role] || []).includes(next)) return "Bu holatni o'rnatishga ruxsatingiz yo'q";
  // Pickup orders are never handed to a courier
  if (next === 'delivering' && order.delivery_type === 'pickup') return "Olib ketiladigan buyurtmani yo'lga chiqarib bo'lmaydi";
  if (actor.role === 'admin') return null;

  if (actor.role === 'restaurant' && actor.branchId && order.branch_id && order.branch_id !== actor.branchId) {
    return 'Bu buyurtma boshqa filialga tegishli';
  }
  if (next === order.status) return null; // no-op
  if (!(TRANSITIONS[order.status] || []).includes(next)) {
    return `Buyurtma "${order.status}" holatidan "${next}" holatiga o'tkazib bo'lmaydi`;
  }
  const isPickup = order.delivery_type === 'pickup';
  if (actor.role === 'restaurant' && next === 'completed' && !isPickup) {
    return "Oshxona faqat olib ketiladigan buyurtmani yakunlay oladi";
  }
  if (actor.role === 'courier') {
    if (next === 'completed' && order.status !== 'delivering') return "Avval buyurtmani qabul qilib, yo'lga chiqing";
    if (next === 'cancelled' && !['ready', 'delivering'].includes(order.status)) {
      return "Kuryer faqat o'zi olgan buyurtmani bekor qila oladi";
    }
  }
  return null;
}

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
  ];
  for (const [name, type] of wanted) {
    if (!orderCols.has(name)) await db.prepare(`ALTER TABLE orders ADD COLUMN ${name} ${type}`).run().catch(() => {});
  }
  await db
    .prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_client_request_id ON orders(client_request_id) WHERE client_request_id IS NOT NULL')
    .run()
    .catch(() => {});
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
): Promise<boolean> {
  const sets = ['status = ?', ...extraSets];
  const res = await db
    .prepare(`UPDATE orders SET ${sets.join(', ')} WHERE id = ? AND status = ?`)
    .bind(next, ...extraBindings, orderId, expectedStatus)
    .run();
  if (!res.meta?.changes) return false;
  if (next !== expectedStatus) {
    await recordStatusEvent(db, orderId, next);
    await applyCoinEffects(db, orderId, next);
  }
  return true;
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

async function applyCoinEffects(db: D1Database, orderId: string, next: string): Promise<void> {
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
        .prepare('UPDATE orders SET cashback_amount = ? WHERE id = ? AND COALESCE(cashback_amount, 0) = 0')
        .bind(cashback, orderId)
        .run();
      if (r.meta?.changes) await db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').bind(cashback, o.user_id).run();
    }
  }

  if (next === 'cancelled') {
    const used = Number(o.coins_used) || 0;
    if (used > 0 && !Number(o.coins_refunded)) {
      const r = await db.prepare('UPDATE orders SET coins_refunded = 1 WHERE id = ? AND COALESCE(coins_refunded, 0) = 0').bind(orderId).run();
      if (r.meta?.changes) await db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').bind(used, o.user_id).run();
    }
    const paid = Number(o.cashback_amount) || 0;
    if (paid > 0) {
      const r = await db.prepare('UPDATE orders SET cashback_amount = 0 WHERE id = ? AND cashback_amount = ?').bind(orderId, paid).run();
      if (r.meta?.changes) await db.prepare('UPDATE users SET coins = MAX(0, coins - ?) WHERE id = ?').bind(paid, o.user_id).run();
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
