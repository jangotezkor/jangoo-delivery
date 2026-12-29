// =========================================================================
// ORDER RATINGS: stars for the food and the courier, one optional comment.
// Database logic only, shared by the HTTP API and the customer Telegram bot.
// =========================================================================

import { normalizePhone } from './security';

export const RATING_COMMENT_MAX = 500;
export const RATING_ORDER_ID_RE = /^[A-Za-z0-9_-]{3,40}$/;

/** SQL condition on an `orders` row: a courier delivered it, so the courier can be rated. */
export const COURIER_RATEABLE_SQL = "COALESCE(delivery_type, 'delivery') != 'pickup' AND COALESCE(courier_id, '') != ''";

export interface RatingOrder {
  id: string;
  status: string;
  phone: string | null;
  customer_phone: string | null;
  branch_id: string | null;
  delivery_type: string | null;
  courier_id: string | null;
  delivery_confirmed_by: string | null;
  not_received_at: number | null;
  delivered_at: number | null;
}

export interface Rating {
  foodStars: number;
  courierStars: number | null;
  comment: string | null;
}

export type SaveRatingResult = { ok: true; rating: Rating; stored: boolean } | { ok: false; reason: 'not_completed' | 'need_food' };

const RATING_SQL = 'SELECT food_stars as foodStars, courier_stars as courierStars, comment FROM order_ratings WHERE order_id = ?';

export function loadRatingOrder(db: D1Database, id: string): Promise<RatingOrder | null> {
  return db
    .prepare(
      'SELECT id, status, phone, customer_phone, branch_id, delivery_type, courier_id, delivery_confirmed_by, not_received_at, delivered_at FROM orders WHERE id = ?',
    )
    .bind(id)
    .first<RatingOrder>();
}

export function ownsOrder(order: RatingOrder, phone: unknown): boolean {
  const mine = normalizePhone(phone);
  return Boolean(mine) && [order.phone, order.customer_phone].map(normalizePhone).includes(mine);
}

export function canRateCourier(order: RatingOrder): boolean {
  return order.status === 'completed' && order.delivery_type !== 'pickup' && Boolean(order.courier_id);
}

export function getRating(db: D1Database, orderId: string): Promise<Rating | null> {
  return db.prepare(RATING_SQL).bind(orderId).first<Rating>();
}

/**
 * Stores what is still empty; a value that is already there is never changed. One batch (one transaction).
 * `stored` is false when nothing new was written. A value that was refused (the order changed meanwhile)
 * is an error, not "already saved".
 */
export async function saveRating(
  db: D1Database,
  order: RatingOrder,
  input: { foodStars?: number; courierStars?: number; comment?: string | null; userId: string | null; phone: string; source: 'bot' | 'app' },
): Promise<SaveRatingResult> {
  const now = Date.now();
  const courierStars = input.courierStars ?? null;
  const comment = input.comment || null;
  const statements: D1PreparedStatement[] = [];
  if (input.foodStars) {
    statements.push(
      db
        .prepare(
          `INSERT INTO order_ratings (order_id, user_id, phone, branch_id, courier_id, food_stars, courier_stars, comment, source, created_at, updated_at)
           SELECT o.id, ?, ?, o.branch_id, NULL, ?, NULL, NULL, ?, ?, ? FROM orders o WHERE o.id = ? AND o.status = 'completed'
           ON CONFLICT(order_id) DO NOTHING`,
        )
        .bind(input.userId, input.phone, input.foodStars, input.source, now, now, order.id),
    );
  }
  if (courierStars !== null || comment !== null) {
    // ?1 = order id, ?2 = courier stars, ?3 = comment, ?4 = now
    const eligible = `EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND status = 'completed' AND ${COURIER_RATEABLE_SQL})`;
    const newCourierStar = `courier_stars IS NULL AND ?2 IS NOT NULL AND ${eligible}`;
    statements.push(
      db
        .prepare(
          `UPDATE order_ratings SET
             courier_id = CASE WHEN ${newCourierStar} THEN (SELECT courier_id FROM orders WHERE id = ?1) ELSE courier_id END,
             courier_stars = CASE WHEN ${newCourierStar} THEN ?2 ELSE courier_stars END,
             comment = COALESCE(comment, ?3),
             updated_at = ?4
           WHERE order_id = ?1
             AND EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND status = 'completed')
             AND ((${newCourierStar}) OR (comment IS NULL AND ?3 IS NOT NULL))`,
        )
        .bind(order.id, courierStars, comment, now),
    );
  }
  statements.push(db.prepare(RATING_SQL).bind(order.id));

  const results = await db.batch(statements);
  const stored = results.slice(0, -1).some(r => Boolean(r.meta?.changes));
  const rating = results[results.length - 1].results[0] as unknown as Rating | undefined;
  if (rating) {
    const refused = !stored && ((courierStars !== null && rating.courierStars === null) || (comment !== null && rating.comment === null));
    return refused ? { ok: false, reason: 'not_completed' } : { ok: true, rating, stored };
  }
  const current = await db.prepare('SELECT status FROM orders WHERE id = ?').bind(order.id).first<{ status: string }>();
  return { ok: false, reason: current?.status === 'completed' ? 'need_food' : 'not_completed' };
}

/**
 * True exactly once per order, and only when the bot can really ask: the order is completed, not rated yet
 * and its phone has a linked Telegram account.
 */
export async function claimSurvey(db: D1Database, orderId: string, phone: string): Promise<boolean> {
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO rating_surveys (order_id, sent_at)
       SELECT o.id, ? FROM orders o WHERE o.id = ? AND o.status = 'completed'
          AND NOT EXISTS (SELECT 1 FROM order_ratings r WHERE r.order_id = o.id)
          AND EXISTS (SELECT 1 FROM users WHERE phone = ? AND telegram_id IS NOT NULL)`,
    )
    .bind(Date.now(), orderId, phone)
    .run();
  return Boolean(r.meta?.changes);
}

/** Averages and the newest comments for the admin panel. Only orders that are (still) completed count. */
export async function adminRatings(db: D1Database) {
  const from = "FROM order_ratings r JOIN orders o ON o.id = r.order_id AND o.status = 'completed'";
  const [branches, couriers, latest] = await Promise.all([
    db
      .prepare(
        `SELECT r.branch_id as branchId, b.name_uz as name, AVG(r.food_stars) as avg, COUNT(*) as count
           ${from} LEFT JOIN branches b ON b.id = r.branch_id
          GROUP BY r.branch_id ORDER BY avg DESC, count DESC`,
      )
      .all(),
    db
      .prepare(
        `SELECT r.courier_id as courierId, COALESCE(s.name, MAX(o.courier_name)) as name, AVG(r.courier_stars) as avg, COUNT(*) as count
           ${from} LEFT JOIN staff_accounts s ON s.id = r.courier_id
          WHERE r.courier_stars IS NOT NULL
          GROUP BY r.courier_id ORDER BY avg DESC, count DESC`,
      )
      .all(),
    db
      .prepare(
        `SELECT r.order_id as orderId, b.name_uz as branchName, r.food_stars as foodStars, r.courier_stars as courierStars, r.comment, r.created_at as createdAt
           ${from} LEFT JOIN branches b ON b.id = r.branch_id
          WHERE r.comment IS NOT NULL
          ORDER BY r.created_at DESC LIMIT 20`,
      )
      .all(),
  ]);
  return { branches: branches.results, couriers: couriers.results, latest: latest.results };
}
