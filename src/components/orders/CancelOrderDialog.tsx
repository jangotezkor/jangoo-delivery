import React, { useEffect, useState } from 'react';
import { Ban, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useBackLayer } from '../../hooks/useBackStack';
import { useNow } from '../../hooks/useNow';
import { cancelMsLeft } from '../../utils/orderRules';
import type { Order } from '../../types';

const REASONS: { uz: string; ru: string }[] = [
  { uz: "Rejalarim o'zgardi", ru: 'Мои планы изменились' },
  { uz: "Boshqa taom buyurtma bermoqchiman", ru: 'Хочу заказать другое блюдо' },
  { uz: "Yetkazish manzili noto'g'ri ko'rsatilgan", ru: 'Неверно указан адрес доставки' },
  { uz: "Kutish vaqti uzoq bo'lib ketdi", ru: 'Слишком долгое ожидание' },
  { uz: 'Adashib buyurtma berdim', ru: 'Заказал по ошибке' },
];

const ERRORS: Record<string, { uz: string; ru: string }> = {
  AUTH: { uz: 'Qayta kiring', ru: 'Войдите снова' },
  KITCHEN_ACCEPTED: { uz: "Oshxona buyurtmani qabul qilgan. Oshxonaga qo'ng'iroq qiling.", ru: 'Кухня уже приняла заказ. Позвоните на кухню.' },
  CANCEL_WINDOW_EXPIRED: { uz: "Bekor qilish vaqti tugadi. Oshxonaga qo'ng'iroq qiling.", ru: 'Время отмены истекло. Позвоните на кухню.' },
  PAID_ONLINE: { uz: "Onlayn to'langan buyurtmani bekor qilish uchun oshxonaga qo'ng'iroq qiling.", ru: 'Чтобы отменить оплаченный онлайн заказ, позвоните на кухню.' },
  NETWORK: { uz: "Internet aloqasi yo'q. Qayta urinib ko'ring.", ru: 'Нет интернета. Попробуйте ещё раз.' },
};

/** Customer cancel dialog (30 s window). The server has the last word. */
export const CancelOrderDialog: React.FC<{ order: Order | null; onClose: () => void }> = ({ order, onClose }) => {
  const { lang, orders, cancelMyOrder } = useApp();
  const ru = lang === 'ru';
  const [reasonIdx, setReasonIdx] = useState(0);
  const [custom, setCustom] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Dialog is above the status page: Back / Escape close it first
  useBackLayer(!!order, onClose);

  useEffect(() => {
    if (order) {
      setReasonIdx(0);
      setCustom('');
      setError(null);
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id]);

  const live = order ? orders.find(o => o.id === order.id) ?? order : null;
  const now = useNow(1000, !!order);
  const msLeft = live ? cancelMsLeft(live, now) : 0;
  const accepted = !!live && live.status !== 'received' && live.status !== 'cancelled';

  // Cancelled (by us or elsewhere): nothing left to do
  useEffect(() => {
    if (order && live?.status === 'cancelled') onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live?.status]);

  if (!order || !live) return null;

  const submit = async () => {
    if (busy || accepted || msLeft <= 0) return;
    const reason = custom.trim() || (ru ? REASONS[reasonIdx].ru : REASONS[reasonIdx].uz);
    setBusy(true);
    setError(null);
    const res = await cancelMyOrder(live.id, reason);
    setBusy(false);
    if (!res.ok) {
      const known = res.code ? ERRORS[res.code] : undefined;
      setError(known ? (ru ? known.ru : known.uz) : ru ? 'Не удалось отменить заказ' : "Bekor qilib bo'lmadi");
      return;
    }
    onClose();
  };

  const info = accepted
    ? ru ? 'Кухня уже приняла заказ' : 'Oshxona buyurtmani qabul qildi'
    : msLeft > 0
      ? ru ? `Осталось ${Math.ceil(msLeft / 1000)} с на отмену` : `Bekor qilish uchun ${Math.ceil(msLeft / 1000)} soniya qoldi`
      : ru ? 'Время отмены истекло. Позвоните на кухню.' : "Bekor qilish vaqti tugadi. Oshxonaga qo'ng'iroq qiling.";
  const blocked = accepted || msLeft <= 0;

  return (
    <div role="dialog" aria-modal="true" aria-label={ru ? 'Отмена заказа' : 'Buyurtmani bekor qilish'} className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-app-surface rounded-3xl max-w-sm w-full p-5 border border-gray-100 dark:border-app-border shadow-2xl space-y-4 text-gray-900 dark:text-white">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-app-border">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-400 min-w-0">
            <Ban className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h3 className="font-black text-base text-gray-900 dark:text-white truncate">{ru ? 'Отмена заказа' : 'Buyurtmani bekor qilish'}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={ru ? 'Закрыть' : 'Yopish'}
            className="min-h-11 min-w-11 -mr-2 rounded-full flex items-center justify-center text-gray-500 dark:text-app-muted hover:bg-gray-100 dark:hover:bg-app-raised"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-gray-600 dark:text-app-muted break-words">
          #{live.id} · {ru ? 'выберите причину' : 'sababni tanlang'}
        </p>
        <p role="status" className={`text-sm font-bold ${blocked ? 'text-red-700 dark:text-red-400' : 'text-amber-800 dark:text-amber-400'}`}>
          {info}
        </p>

        <div className="space-y-2">
          {REASONS.map((r, i) => (
            <label
              key={r.uz}
              className={`flex items-center gap-2.5 min-h-11 px-3 rounded-xl border cursor-pointer text-sm transition-colors ${
                reasonIdx === i
                  ? 'border-brand-700 bg-brand-50 dark:bg-brand-950/40 font-bold text-brand-900 dark:text-brand-200'
                  : 'border-gray-200 dark:border-app-border text-gray-700 dark:text-app-muted'
              }`}
            >
              <input type="radio" name="cancel_reason" checked={reasonIdx === i} onChange={() => setReasonIdx(i)} className="w-4 h-4 accent-brand-700 shrink-0" />
              <span className="min-w-0">{ru ? r.ru : r.uz}</span>
            </label>
          ))}
        </div>

        <div>
          <label htmlFor="cancel-custom" className="block text-xs font-bold text-gray-500 dark:text-app-muted mb-1">
            {ru ? 'Другая причина (необязательно)' : 'Boshqa sabab (ixtiyoriy)'}
          </label>
          <textarea
            id="cancel-custom"
            value={custom}
            onChange={e => setCustom(e.target.value)}
            rows={2}
            maxLength={200}
            className="w-full text-sm p-3 rounded-xl border border-gray-200 dark:border-app-border bg-gray-50 dark:bg-app-raised text-gray-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-brand-700"
          />
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm font-semibold text-red-800 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-11 rounded-xl border border-gray-200 dark:border-app-border text-gray-700 dark:text-app-text font-bold text-sm hover:bg-gray-100 dark:hover:bg-app-raised"
          >
            {ru ? 'Назад' : 'Ortga qaytish'}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={blocked || busy}
            className="flex-1 min-h-11 rounded-xl bg-red-700 hover:bg-red-800 text-white font-bold text-sm active:scale-95 motion-reduce:active:scale-100 disabled:opacity-50 disabled:active:scale-100"
          >
            {busy ? (ru ? 'Отмена…' : 'Bekor qilinmoqda…') : ru ? 'Подтвердить' : 'Tasdiqlash'}
          </button>
        </div>
      </div>
    </div>
  );
};
