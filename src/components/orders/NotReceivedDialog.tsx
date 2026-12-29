import React, { useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useBackLayer } from '../../hooks/useBackStack';
import type { Order } from '../../types';

/** Confirms a "I did not get my order" report. The server has the last word. */
export const NotReceivedDialog: React.FC<{ order: Order | null; onClose: () => void }> = ({ order, onClose }) => {
  const { lang, reportNotReceived } = useApp();
  const ru = lang === 'ru';
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Dialog is above the status page: Back / Escape close it first
  useBackLayer(!!order, onClose);

  useEffect(() => {
    setError(null);
    setBusy(false);
  }, [order?.id]);

  if (!order) return null;

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await reportNotReceived(order.id);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onClose();
  };

  const title = ru ? 'Я не получил заказ' : 'Buyurtmani olmadim';

  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-app-surface rounded-3xl max-w-sm w-full p-5 border border-gray-100 dark:border-app-border shadow-2xl space-y-4 text-gray-900 dark:text-white">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-app-border">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-400 min-w-0">
            <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h3 className="font-black text-base text-gray-900 dark:text-white truncate">{title}</h3>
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

        <p className="text-sm text-gray-600 dark:text-app-muted">
          {ru
            ? 'Подтвердите, если курьер не передал вам еду. Администратор свяжется с вами.'
            : "Kuryer taomni sizga topshirmagan bo'lsa, tasdiqlang. Administrator siz bilan bog'lanadi."}
        </p>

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
            {ru ? 'Назад' : 'Ortga'}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="flex-1 min-h-11 rounded-xl bg-red-700 hover:bg-red-800 text-white font-bold text-sm active:scale-95 motion-reduce:active:scale-100 disabled:opacity-50 disabled:active:scale-100"
          >
            {ru ? 'Да, не получил' : 'Ha, olmadim'}
          </button>
        </div>
      </div>
    </div>
  );
};
