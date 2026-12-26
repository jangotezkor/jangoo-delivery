import type { AppSettings, Branch, Order, OrderStatus } from '../types';

export const ACTIVE_STATUSES: OrderStatus[] = ['received', 'cooking', 'ready', 'delivering'];

export const CANCEL_WINDOW_MS = 30_000;

export function isActiveOrder(o: Pick<Order, 'status'>): boolean {
  return ACTIVE_STATUSES.includes(o.status);
}

/** Milliseconds the customer can still cancel the order on their own (0 = call the kitchen). */
export function cancelMsLeft(o: Order, now: number): number {
  if (o.status !== 'received' || o.paymentMethod !== 'cash') return 0;
  const placed = o.placedAt ?? o.createdAt ?? 0;
  if (!placed) return 0;
  return Math.max(0, placed + CANCEL_WINDOW_MS - now);
}

export function branchPhone(o: Order, branches: Branch[], settings: Pick<AppSettings, 'supportPhone'>): string {
  const branch = branches.find(b => b.id === o.branchId);
  return branch?.phone || settings.supportPhone || '';
}
