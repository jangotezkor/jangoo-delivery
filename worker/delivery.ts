// =========================================================================
// DELIVERY CODE and "NOT RECEIVED" reports. Database logic only.
// The code must never leave this module towards staff, logs or anonymous callers:
// only the order owner (app list) and the customer bot message read it.
// =========================================================================

import { randomDigits } from './security';

export const DELIVERY_CODE_MAX_TRIES = 5;
export const NOT_RECEIVED_WINDOW_MS = 86_400_000;

const CODE_LENGTH = 4;
const CODE_RE = /^\d{4}$/;

/** Column changes that go with a status change. Append to the SAME UPDATE that writes `status`. */
export function deliverySets(next: string): { sets: string[]; bindings: unknown[] } {
  if (next === 'delivering') {
    return {
      sets: ['delivery_code = ?', 'delivery_code_tries = 0', 'courier_taken_at = ?', 'late_alerted_at = NULL', 'delivery_confirmed_by = NULL', 'delivered_at = NULL'],
      bindings: [randomDigits(CODE_LENGTH), Date.now()],
    };
  }
  const cleared = ['delivery_code = NULL', 'delivery_code_tries = 0', 'late_alerted_at = NULL'];
  if (next === 'completed') return { sets: [...cleared, 'delivered_at = ?'], bindings: [Date.now()] };
  if (next === 'cancelled') return { sets: cleared, bindings: [] };
  return { sets: [...cleared, 'courier_taken_at = NULL', 'delivery_confirmed_by = NULL', 'delivered_at = NULL'], bindings: [] };
}

export interface CodeFailure {
  status: number;
  code: string;
  error: string;
  attemptsLeft?: number;
  event?: 'code_created' | 'code_locked';
}

const failure = (code: string, error: string, extra: Partial<CodeFailure> = {}): CodeFailure => ({ status: 409, code, error, ...extra });

export const codeLockedFailure = (event?: 'code_locked'): CodeFailure =>
  failure(
    'DELIVERY_CODE_LOCKED',
    "Kod 5 marta noto'g'ri kiritildi. Endi buyurtmani faqat admin yakunlaydi. Adminga qo'ng'iroq qiling.",
    event ? { event } : {},
  );

export const cleanDeliveryCode = (code: unknown): string => String(code ?? '').replace(/\s+/g, '');

const OWN = "(courier_id IS NULL OR courier_id = '' OR courier_id = ?)";

/**
 * Checks what a courier typed. Wrong tries are counted here, BEFORE the completing UPDATE, so parallel
 * requests can't get more than DELIVERY_CODE_MAX_TRIES guesses. null = nothing to refuse: the guarded
 * completing UPDATE (`delivery_code = ? AND tries < max`) decides.
 */
export async function checkDeliveryCode(db: D1Database, orderId: string, staffId: string, code: string): Promise<CodeFailure | null> {
  // An order that was already on the way without a code gets one now
  const created = await db
    .prepare(
      `UPDATE orders SET delivery_code = ?, delivery_code_tries = 0 WHERE id = ? AND status = 'delivering' AND COALESCE(delivery_code, '') = '' AND ${OWN}`,
    )
    .bind(randomDigits(CODE_LENGTH), orderId, staffId)
    .run();
  if (created.meta?.changes) {
    return failure('DELIVERY_CODE_SENT', "Bu buyurtmada kod yo'q edi. Kod hozir mijozga yuborildi. Mijozdan so'rab, qayta urinib ko'ring.", {
      event: 'code_created',
    });
  }
  const row = await db.prepare('SELECT delivery_code_tries AS n FROM orders WHERE id = ?').bind(orderId).first<{ n: number | null }>();
  if (Number(row?.n) >= DELIVERY_CODE_MAX_TRIES) return codeLockedFailure();

  const typed = cleanDeliveryCode(code);
  if (!typed) return failure('DELIVERY_CODE_REQUIRED', "Mijozdan 4 xonali yetkazish kodini so'rang. Kod maydoni ko'rinmasa, ilovani yopib qayta oching.");
  if (!CODE_RE.test(typed)) return failure('DELIVERY_CODE_FORMAT', "Kod 4 ta raqamdan iborat bo'lishi kerak.", { status: 400 });

  const wrong = await db
    .prepare(
      `UPDATE orders SET delivery_code_tries = COALESCE(delivery_code_tries, 0) + 1
        WHERE id = ? AND status = 'delivering' AND ${OWN} AND delivery_code != ? AND COALESCE(delivery_code_tries, 0) < ?
        RETURNING delivery_code_tries AS n`,
    )
    .bind(orderId, staffId, typed, DELIVERY_CODE_MAX_TRIES)
    .first<{ n: number }>();
  if (!wrong) return null;
  const left = DELIVERY_CODE_MAX_TRIES - Number(wrong.n);
  // Exactly one request ever reaches the limit, so the admins are alerted once
  if (left <= 0) return codeLockedFailure('code_locked');
  return failure('DELIVERY_CODE_WRONG', `Kod noto'g'ri. Yana ${left} ta urinish qoldi.`, { attemptsLeft: left });
}

/** SQL condition on an `orders` row: the customer may still report "not received". */
export const CAN_REPORT_SQL =
  "status = 'completed' AND COALESCE(delivery_type, 'delivery') != 'pickup' AND COALESCE(delivery_confirmed_by, '') != 'code' AND not_received_at IS NULL " +
  `AND delivered_at > CAST(strftime('%s','now') AS INTEGER) * 1000 - ${NOT_RECEIVED_WINDOW_MS}`;

export interface ReportableOrder {
  status: string;
  delivery_type: string | null;
  delivery_confirmed_by: string | null;
  not_received_at: number | null;
  delivered_at: number | null;
}

/** Same rule as CAN_REPORT_SQL. An order handed over with the customer's code can never be reported. */
export function canReportNotReceived(order: ReportableOrder, now = Date.now()): boolean {
  return (
    order.status === 'completed' &&
    order.delivery_type !== 'pickup' &&
    order.delivery_confirmed_by !== 'code' &&
    !order.not_received_at &&
    Number(order.delivered_at) > now - NOT_RECEIVED_WINDOW_MS
  );
}

export type ClaimNotReceivedResult = 'stored' | 'already' | 'not_completed' | 'pickup' | 'confirmed_by_code' | 'expired';

/** Stores the report once. Money, status and courier payout are never touched: the admin decides. */
export async function claimNotReceived(db: D1Database, orderId: string): Promise<ClaimNotReceivedResult> {
  const now = Date.now();
  const res = await db
    .prepare(
      `UPDATE orders SET not_received_at = ? WHERE id = ? AND status = 'completed' AND COALESCE(delivery_type, 'delivery') != 'pickup'
          AND COALESCE(delivery_confirmed_by, '') != 'code' AND not_received_at IS NULL AND delivered_at > ?`,
    )
    .bind(now, orderId, now - NOT_RECEIVED_WINDOW_MS)
    .run();
  if (res.meta?.changes) return 'stored';
  const o = await db
    .prepare('SELECT status, delivery_type, delivery_confirmed_by, not_received_at FROM orders WHERE id = ?')
    .bind(orderId)
    .first<ReportableOrder>();
  if (!o) return 'not_completed';
  if (o.delivery_type === 'pickup') return 'pickup';
  if (o.not_received_at) return 'already';
  if (o.delivery_confirmed_by === 'code') return 'confirmed_by_code';
  if (o.status !== 'completed') return 'not_completed';
  return 'expired';
}
