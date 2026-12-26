import type { Order } from '../types';

type Lang = 'uz' | 'ru';
export type StatusTone = 'active' | 'success' | 'danger';
export type StepState = 'done' | 'current' | 'waiting' | 'cancelled';
export interface TimelineStep {
  key: string;
  label: string;
  state: StepState;
  time?: string;
}

const t = (lang: Lang, uz: string, ru: string) => (lang === 'ru' ? ru : uz);

export function getOrderStatusView(order: Order, lang: Lang): { label: string; headline: string; tone: StatusTone } {
  const pickup = order.deliveryType === 'pickup';
  switch (order.status) {
    case 'received':
      return { label: t(lang, 'Yuborildi', 'Отправлен'), headline: t(lang, "Oshxona tasdig'ini kutyapmiz", 'Ждём подтверждения кухни'), tone: 'active' };
    case 'cooking':
      return { label: t(lang, 'Tayyorlanmoqda', 'Готовится'), headline: t(lang, 'Taomingiz tayyorlanmoqda', 'Ваш заказ готовится'), tone: 'active' };
    case 'ready':
      return {
        label: t(lang, 'Tayyor', 'Готов'),
        headline: pickup ? t(lang, 'Olib ketishingiz mumkin', 'Можно забирать') : t(lang, 'Kuryerga topshiriladi', 'Передаём курьеру'),
        tone: 'active',
      };
    case 'delivering':
      return { label: t(lang, 'Yetkazilmoqda', 'В пути'), headline: t(lang, "Kuryer yo'lda", 'Курьер в пути'), tone: 'active' };
    case 'completed':
      return {
        label: pickup ? t(lang, 'Olib ketildi', 'Выдан') : t(lang, 'Yetkazildi', 'Доставлен'),
        headline: t(lang, 'Yoqimli ishtaha!', 'Приятного аппетита!'),
        tone: 'success',
      };
    default: {
      const who =
        order.cancelledBy === 'customer'
          ? t(lang, 'Siz bekor qildingiz', 'Вы отменили заказ')
          : order.cancelledBy === 'restaurant'
            ? t(lang, 'Oshxona bekor qildi', 'Кухня отменила заказ')
            : order.cancelledBy === 'courier'
              ? t(lang, 'Kuryer bekor qildi', 'Курьер отменил заказ')
              : t(lang, 'Buyurtma bekor qilindi', 'Заказ отменён');
      const reason = order.cancelReason ? ` · ${t(lang, 'Sabab', 'Причина')}: ${order.cancelReason}` : '';
      return { label: t(lang, 'Bekor qilindi', 'Отменён'), headline: who + reason, tone: 'danger' };
    }
  }
}

function clock(ms?: number): string | undefined {
  if (!ms || !Number.isFinite(ms)) return undefined;
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function getTimeline(order: Order, lang: Lang): TimelineStep[] {
  const pickup = order.deliveryType === 'pickup';
  const times = order.statusTimes || {};
  const online = order.paymentMethod !== 'cash';
  // Steps: 0 sent, 1 accepted, 2 cooking, 3 ready, 4 delivering (delivery only), 5 done
  const defs = [
    { key: 'sent', label: t(lang, 'Yuborildi', 'Отправлен'), time: times.received ?? order.createdAt },
    {
      key: 'accepted',
      label: online ? t(lang, "To'lov qabul qilindi", 'Оплата получена') : t(lang, 'Qabul qilindi', 'Принят'),
      time: times.cooking,
    },
    { key: 'cooking', label: t(lang, 'Tayyorlanmoqda', 'Готовится'), time: undefined as number | undefined },
    { key: 'ready', label: t(lang, 'Tayyor', 'Готов'), time: times.ready },
    { key: 'delivering', label: t(lang, 'Yetkazilmoqda', 'В пути'), time: times.delivering },
    {
      key: 'done',
      label: pickup ? t(lang, 'Olib ketildi', 'Выдан') : t(lang, 'Yetkazildi', 'Доставлен'),
      time: times.completed,
    },
  ];
  const use = pickup ? defs.filter(d => d.key !== 'delivering') : defs;

  if (order.status === 'cancelled') {
    const reached = use.filter(d => d.key === 'sent' || (d.key === 'accepted' && times.cooking) || (d.key === 'cooking' && times.cooking) || (d.key === 'ready' && times.ready) || (d.key === 'delivering' && times.delivering));
    const steps: TimelineStep[] = reached.map(d => ({ key: d.key, label: d.label, state: 'done', time: clock(d.time) }));
    steps.push({ key: 'cancelled', label: t(lang, 'Bekor qilindi', 'Отменён'), state: 'cancelled', time: clock(times.cancelled) });
    return steps;
  }

  let status = order.status;
  if (pickup && status === 'delivering') status = 'ready';
  const curKey: string | null =
    status === 'cooking' ? 'cooking' : status === 'ready' ? 'ready' : status === 'delivering' ? 'delivering' : null;
  const allDone = status === 'completed';
  const curIdx = curKey ? use.findIndex(d => d.key === curKey) : -1;

  return use.map((d, i): TimelineStep => {
    let state: StepState;
    if (allDone) state = 'done';
    else if (status === 'received') state = i === 0 ? 'done' : 'waiting';
    else state = i < curIdx ? 'done' : i === curIdx ? 'current' : 'waiting';
    // Times only for reached steps (an admin may move a status back)
    let time = state === 'waiting' ? undefined : clock(d.time);
    if (d.key === 'cooking' && state === 'current') time = t(lang, 'Hozir', 'Сейчас');
    return { key: d.key, label: d.label, state, time };
  });
}

/** Largest number in the ETA text ("10-15 daqiqa" gives 15). */
export function parseEtaMinutes(eta?: string): number | null {
  const nums = String(eta || '').match(/\d+/g);
  if (!nums) return null;
  const max = Math.max(...nums.map(Number));
  return Number.isFinite(max) && max > 0 ? max : null;
}

export function getEta(order: Order, now: number): { kind: 'left'; minutes: number } | { kind: 'late' } | { kind: 'none' } {
  if (order.status === 'completed' || order.status === 'cancelled') return { kind: 'none' };
  if (order.status === 'ready' && order.deliveryType === 'pickup') return { kind: 'none' };
  const minutes = parseEtaMinutes(order.eta);
  const base = order.createdAt || order.placedAt;
  if (!minutes || !base) return { kind: 'none' };
  const left = Math.ceil((base + minutes * 60_000 - now) / 60_000);
  return left > 0 ? { kind: 'left', minutes: left } : { kind: 'late' };
}

const PAYMENT_LABELS: Record<string, { uz: string; ru: string }> = {
  cash: { uz: 'Naqd', ru: 'Наличные' },
  card: { uz: 'Karta', ru: 'Карта' },
  click: { uz: 'Click', ru: 'Click' },
  payme: { uz: 'Payme', ru: 'Payme' },
  paynet: { uz: 'Paynet', ru: 'Paynet' },
  gpay: { uz: 'Google Pay', ru: 'Google Pay' },
};

export function paymentLabel(method: string | undefined, lang: Lang): string {
  const m = PAYMENT_LABELS[String(method || 'cash')];
  return m ? m[lang === 'ru' ? 'ru' : 'uz'] : String(method || '');
}
