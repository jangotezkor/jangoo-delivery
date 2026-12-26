import React from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useNow } from '../../hooks/useNow';
import { getEta, getOrderStatusView } from '../../utils/orderStatusView';
import { toServerTime } from '../../utils/serverTime';
import type { Order } from '../../types';

/** One-tap summary of an in-progress order; opens the full-screen status page. */
export const ActiveOrderCard: React.FC<{ order: Order; extraCount?: number; onOpen: (id: string) => void }> = ({ order, extraCount, onOpen }) => {
  const { lang } = useApp();
  const ru = lang === 'ru';
  const now = useNow(15000);
  const view = getOrderStatusView(order, lang);
  const eta = getEta(order, toServerTime(now));

  let etaText = '';
  if (eta.kind === 'left') etaText = ru ? `~${eta.minutes} мин` : `~${eta.minutes} daq`;
  else if (eta.kind === 'late') etaText = ru ? 'задерживается' : 'kechikyapti';

  const title = ru ? 'Активный заказ' : 'Faol buyurtma';
  const summary = etaText ? `${view.label} · ${etaText}` : view.label;

  return (
    <button
      type="button"
      onClick={() => onOpen(order.id)}
      aria-label={`${title}: ${summary}${extraCount ? ` (+${extraCount})` : ''}`}
      className="w-full min-h-14 px-4 py-3 rounded-2xl bg-white dark:bg-app-surface border border-brand-200 dark:border-brand-900 shadow-xs flex items-center gap-3 text-left active:scale-[0.99] motion-reduce:active:scale-100 transition-transform"
    >
      <span className="relative flex w-3 h-3 shrink-0" aria-hidden="true">
        <span className="absolute inset-0 rounded-full bg-brand-700 opacity-40 animate-ping motion-reduce:animate-none" />
        <span className="relative w-3 h-3 rounded-full bg-brand-700" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-gray-500 dark:text-app-muted">{title}</span>
        <span className="block text-sm font-bold text-gray-900 dark:text-white truncate">{summary}</span>
      </span>
      {extraCount ? (
        <span className="shrink-0 min-w-6 px-2 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-800 dark:text-brand-300 text-xs font-bold text-center">
          +{extraCount}
        </span>
      ) : null}
      <ChevronRight className="w-5 h-5 text-gray-400 dark:text-app-muted shrink-0" aria-hidden="true" />
    </button>
  );
};
