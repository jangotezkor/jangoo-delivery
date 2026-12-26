import type { AppSettings, Branch, Order, OrderStatus } from '../types';
import { toServerTime } from './serverTime';

export const ACTIVE_STATUSES: OrderStatus[] = ['received', 'cooking', 'ready', 'delivering'];

export const CANCEL_WINDOW_MS = 30_000;

export function isActiveOrder(o: Pick<Order, 'status'>): boolean {
  return ACTIVE_STATUSES.includes(o.status);
}

/** Milliseconds the customer can still cancel the order on their own (0 = call the kitchen). */
export function cancelMsLeft(o: Order, now: number): number {
  if (o.status !== 'received' || o.paymentMethod !== 'cash') return 0;
  // placedAt is device time; without it, measure from the server's created time on the server clock
  let elapsed: number;
  if (o.placedAt) elapsed = now - o.placedAt;
  else if (o.createdAt) elapsed = toServerTime(now) - o.createdAt;
  else return 0;
  return Math.min(CANCEL_WINDOW_MS, Math.max(0, CANCEL_WINDOW_MS - elapsed));
}

export function branchPhone(o: Order, branches: Branch[], settings: Pick<AppSettings, 'supportPhone'>): string {
  const branch = branches.find(b => b.id === o.branchId);
  return branch?.phone || settings.supportPhone || '';
}
