import { useEffect, useState } from 'react';
import type { Order } from '../../types';

const ACTIVE = new Set(['received', 'cooking', 'ready', 'delivering']);

/** The server never marks orders as late, so lateness is computed: an active order older than the promised time. */
export const isLate = (o: Pick<Order, 'status' | 'createdAt'>, estimatedMinutes: number, now = Date.now()): boolean => {
  if (!ACTIVE.has(o.status) || !o.createdAt) return false;
  const limit = (Number(estimatedMinutes) > 0 ? Number(estimatedMinutes) : 30) * 60_000;
  return now - Number(o.createdAt) > limit;
};

/** One shared clock for lateness: re-renders the caller once a minute. */
export const useMinuteNow = (): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
};
