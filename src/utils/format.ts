// One number / money format for the whole Mini App: "42 000" (space as thousands separator).

export function formatSum(value: unknown): string {
  const n = Math.round(Number(value) || 0);
  return n.toLocaleString('ru-RU');
}

/**
 * J-Coins cashback for an order, the same formula as the server (worker/orderStatus.ts):
 * percent of the food total after promo / coin discounts; delivery fee and tips excluded.
 * It is credited when the order is delivered.
 */
export function cashbackFor(subtotal: number, discount: number, percent: number | undefined): number {
  const p = Number.isFinite(Number(percent)) ? Number(percent) : 5;
  return Math.max(0, Math.round((Math.max(0, subtotal - discount) * p) / 100));
}

/** Telegram Mini App helpers that are safe in a normal browser too. */
export function openTelegramLink(url: string): void {
  const tg = (window as any).Telegram?.WebApp;
  try {
    if (tg?.openTelegramLink && /^https:\/\/t\.me\//.test(url)) {
      tg.openTelegramLink(url);
      return;
    }
  } catch {}
  window.open(url, '_blank', 'noopener');
}

export function telegramUrl(handle: string | undefined, fallback = 'Jangoo_Tezkor_bot'): string {
  const clean = String(handle || fallback).replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '').trim() || fallback;
  return `https://t.me/${clean}`;
}

export function telLink(phone: string | undefined): string {
  return `tel:${String(phone || '').replace(/[^\d+]/g, '')}`;
}

export function showAppAlert(message: string): void {
  const tg = (window as any).Telegram?.WebApp;
  try {
    if (tg?.showAlert && tg.isVersionAtLeast?.('6.2')) {
      tg.showAlert(message);
      return;
    }
  } catch {}
  window.alert(message);
}

export interface SavedAddressParts {
  address: string;
  apartment?: string;
  entrance?: string;
  floor?: string;
  intercom?: string;
  landmark?: string;
  courierNote?: string;
}

/** Full one-line delivery address from a saved address (same format the address form builds). */
export function formatSavedAddress(a: SavedAddressParts): string {
  let full = String(a.address || '').trim();
  if (a.apartment) full += `, ${a.apartment}-xonadon`;
  if (a.entrance) full += `, ${a.entrance}-podezd`;
  if (a.floor) full += `, ${a.floor}-qavat`;
  if (a.intercom?.trim()) full += `, domofon ${a.intercom.trim()}`;
  if (a.landmark?.trim()) full += ` (Mo'ljal: ${a.landmark.trim()})`;
  if (a.courierNote?.trim()) full += ` | ${a.courierNote.trim()}`;
  return full;
}
