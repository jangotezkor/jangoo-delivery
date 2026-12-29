import React, { useEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useBackLayer } from '../../hooks/useBackStack';

/** Confirms removing finished and cancelled orders from the customer's own list. */
export const ClearHistoryDialog: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { lang, clearOrderHistory } = useApp();
  const ru = lang === 'ru';
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  /** Refuses while the request is in flight. */
  const close = () => {
    if (busyRef.current) return false;
    onClose();
    return true;
  };

  useBackLayer(open, close);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  if (!open) return null;

  const submit = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    const res = await clearOrderHistory();
    busyRef.current = false;
    setBusy(false);
    if (res.ok === false) setError(res.error);
    else onClose();
  };

  const title = ru ? 'Очистить историю' : 'Tarixni tozalash';

  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-app-surface rounded-3xl max-w-sm w-full max-h-[90dvh] overflow-y-auto p-5 border border-gray-100 dark:border-app-border shadow-2xl space-y-4 text-gray-900 dark:text-white">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-app-border">
          <div className="flex items-center gap-2 min-w-0">
            <Trash2 className="w-5 h-5 shrink-0 text-red-700 dark:text-red-400" aria-hidden="true" />
            <h3 className="font-black text-base min-w-0 break-words">{title}</h3>
          </div>
          <button
            type="button"
            onClick={close}
            disabled={busy}
            aria-label={ru ? 'Закрыть' : 'Yopish'}
            className="min-h-11 min-w-11 -mr-2 shrink-0 rounded-full flex items-center justify-center text-gray-500 dark:text-app-muted hover:bg-gray-100 dark:hover:bg-app-raised disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2 text-sm text-gray-600 dark:text-app-muted break-words">
          <p>
            {ru
              ? 'Завершённые и отменённые заказы исчезнут только из вашего списка.'
              : "Yakunlangan va bekor qilingan buyurtmalar faqat sizning ro'yxatingizdan olib tashlanadi."}
          </p>
          <p>{ru ? 'Активные заказы останутся.' : 'Faol buyurtmalar joyida qoladi.'}</p>
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm font-semibold text-red-800 dark:text-red-300 break-words">
            {error}
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={close}
            disabled={busy}
            className="flex-1 min-w-[8rem] min-h-11 px-3 rounded-xl border border-gray-200 dark:border-app-border text-gray-700 dark:text-app-text font-bold text-sm hover:bg-gray-100 dark:hover:bg-app-raised disabled:opacity-50"
          >
            {ru ? 'Назад' : 'Ortga qaytish'}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            aria-busy={busy || undefined}
            className="flex-1 min-w-[8rem] min-h-11 px-3 rounded-xl bg-red-700 hover:bg-red-800 text-white font-bold text-sm active:scale-95 motion-reduce:active:scale-100 disabled:opacity-50 disabled:active:scale-100"
          >
            {busy ? (ru ? 'Очистка…' : 'Tozalanmoqda…') : ru ? 'Очистить' : 'Tozalash'}
          </button>
        </div>
      </div>
    </div>
  );
};
