import React from 'react';
import { Ban, Phone } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useNow } from '../../hooks/useNow';
import { branchPhone, cancelMsLeft, isActiveOrder } from '../../utils/orderRules';
import { telLink } from '../../utils/format';
import type { Order } from '../../types';

function formatLeft(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 30 s cancel button for fresh cash orders; afterwards a "call the kitchen" box. */
export const CustomerCancelControl: React.FC<{ order: Order; onRequestCancel: (order: Order) => void }> = ({ order, onRequestCancel }) => {
  const { lang, branches, appSettings } = useApp();
  // The interval keeps running while the order can still be cancelled; the value is always read fresh
  useNow(1000, order.status === 'received' && order.paymentMethod === 'cash');
  const msLeft = cancelMsLeft(order, Date.now());

  if (msLeft > 0) {
    return (
      <button
        type="button"
        onClick={() => onRequestCancel(order)}
        className="min-h-11 px-3.5 rounded-xl border border-red-300 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-bold transition-all active:scale-95 flex items-center space-x-1.5"
      >
        <Ban className="w-4 h-4" />
        <span>
          {lang === 'uz' ? 'Bekor qilish' : 'Отменить'} · {formatLeft(msLeft)}
        </span>
      </button>
    );
  }

  if (!isActiveOrder(order)) return null;
  const phone = branchPhone(order, branches, appSettings);
  return (
    <div className="w-full p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
      <span className="font-semibold leading-snug">
        {lang === 'uz' ? "Bekor qilish uchun oshxonaga qo'ng'iroq qiling" : 'Чтобы отменить, позвоните на кухню'}
      </span>
      {phone && (
        <a
          href={telLink(phone)}
          aria-label={lang === 'uz' ? "Oshxonaga qo'ng'iroq qilish" : 'Позвонить на кухню'}
          className="min-h-11 min-w-11 px-3 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold flex items-center justify-center space-x-1.5 shrink-0"
        >
          <Phone className="w-4 h-4" />
          <span>{lang === 'uz' ? "Qo'ng'iroq" : 'Позвонить'}</span>
        </a>
      )}
    </div>
  );
};
