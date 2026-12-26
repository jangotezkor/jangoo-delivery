import React, { useEffect } from 'react';
import { useBackLayer } from '../hooks/useBackStack';
import { X, Bell, Clock, CheckCircle2, ChefHat, Bike, XCircle, Package } from 'lucide-react';
import { useApp } from '../context/AppContext';

const STATUS_TEXT: Record<string, { uz: string; ru: string; icon: React.ElementType; color: string }> = {
  received: { uz: 'Buyurtma yuborildi', ru: 'Заказ отправлен', icon: Clock, color: 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400' },
  cooking: { uz: 'Oshxona tayyorlashni boshladi', ru: 'Кухня начала готовить', icon: ChefHat, color: 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400' },
  ready: { uz: 'Buyurtma tayyor', ru: 'Заказ готов', icon: Package, color: 'bg-brand-100 dark:bg-brand-950/60 text-brand-700 dark:text-brand-400' },
  delivering: { uz: "Kuryer yo'lda", ru: 'Курьер в пути', icon: Bike, color: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400' },
  completed: { uz: 'Buyurtma yetkazildi', ru: 'Заказ доставлен', icon: CheckCircle2, color: 'bg-brand-100 dark:bg-brand-950/60 text-brand-700 dark:text-brand-400' },
  cancelled: { uz: 'Buyurtma bekor qilindi', ru: 'Заказ отменён', icon: XCircle, color: 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-400' },
};

function timeAgo(at: number, uz: boolean): string {
  const min = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (min < 1) return uz ? 'hozirgina' : 'только что';
  if (min < 60) return uz ? `${min} daqiqa oldin` : `${min} мин назад`;
  const d = new Date(at);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return uz ? `Bugun, ${hm}` : `Сегодня, ${hm}`;
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}, ${hm}`;
}

/** Real notifications only: status changes of the customer's own orders. */
export const NotificationsModal: React.FC = () => {
  const { isNotificationsOpen, setIsNotificationsOpen, lang, notifications, markNotificationsRead, setActiveTab, openOrderStatus, orders } = useApp();
  const uz = lang === 'uz';

  useEffect(() => {
    if (isNotificationsOpen) markNotificationsRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNotificationsOpen]);

  // System back / Escape / Telegram BackButton close this modal
  useBackLayer(isNotificationsOpen, () => setIsNotificationsOpen(false));

  if (!isNotificationsOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="absolute inset-0" onClick={() => setIsNotificationsOpen(false)} />

      <div className="relative z-10 w-full max-w-md bg-white dark:bg-app-surface text-gray-900 dark:text-app-text border border-gray-100 dark:border-app-border rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
        <div className="p-4 border-b border-gray-100 dark:border-app-border flex items-center justify-between">
          <h3 className="font-extrabold text-base text-gray-900 dark:text-white">
            {uz ? 'Bildirishnomalar' : 'Уведомления'}
          </h3>
          <button
            onClick={() => setIsNotificationsOpen(false)}
            aria-label={uz ? 'Yopish' : 'Закрыть'}
            className="w-8 h-8 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-600 dark:text-app-muted hover:bg-gray-200 dark:hover:bg-app-hover transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3">
          {notifications.length === 0 ? (
            <div className="py-10 flex flex-col items-center text-center text-gray-500 dark:text-app-muted">
              <Bell className="w-10 h-10 mb-3 opacity-40" />
              <p className="text-sm font-bold text-gray-700 dark:text-app-text">{uz ? "Bildirishnomalar yo'q" : 'Уведомлений нет'}</p>
              <p className="text-xs mt-1">{uz ? "Buyurtmangiz holati o'zgarganda shu yerda ko'rinadi" : 'Здесь появятся изменения статуса ваших заказов'}</p>
            </div>
          ) : (
            notifications.map(n => {
              const info = STATUS_TEXT[n.status] || STATUS_TEXT.received;
              const pickupDone = n.status === 'completed' && orders.find(o => o.id === n.orderId)?.deliveryType === 'pickup';
              const Icon = info.icon;
              return (
                <button
                  key={n.id}
                  onClick={() => { setIsNotificationsOpen(false); setActiveTab('orders'); openOrderStatus(n.orderId); }}
                  className="w-full text-left p-3.5 rounded-2xl bg-gray-50 dark:bg-app-raised/70 border border-gray-100 dark:border-app-border/60 flex items-start space-x-3"
                >
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${info.color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-bold text-gray-900 dark:text-white">
                      {pickupDone ? (uz ? 'Buyurtma topshirildi' : 'Заказ выдан') : uz ? info.uz : info.ru}
                    </h4>
                    <p className="text-xs text-gray-500 dark:text-app-muted mt-1">#{n.orderId}</p>
                    <span className="text-xs text-gray-400 dark:text-gray-400 mt-1 block font-medium">{timeAgo(n.at, uz)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
