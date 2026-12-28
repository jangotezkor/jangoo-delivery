import React, { useEffect } from 'react';
import { useBackLayer } from '../hooks/useBackStack';
import confetti from 'canvas-confetti';
import { CheckCircle2, Clock, MapPin, Coins, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useLoyaltyEnabled } from '../hooks/useLoyalty';
import { Order } from '../types';
import { cashbackFor, formatSum } from '../utils/format';

interface OrderSuccessModalProps {
  order: Order | null;
  onClose: () => void;
}

export const OrderSuccessModal: React.FC<OrderSuccessModalProps> = ({ order, onClose }) => {
  const { lang, setActiveTab, appSettings, openOrderStatus } = useApp();
  const loyalty = useLoyaltyEnabled();

  useEffect(() => {
    if (order) {
      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          disableForReducedMotion: true
        });
      } catch (e) {}
    }
  }, [order]);

  // System back / Escape / Telegram BackButton close this modal
  useBackLayer(!!order, onClose);

  if (!order) return null;

  // Same formula as the server; credited when the order is delivered
  const earnedCoins = loyalty ? cashbackFor(Number(order.subtotal) || 0, Number(order.discount) || 0, appSettings.cashbackPercent) : 0;

  const handleTrack = () => {
    const id = order.id;
    onClose();
    setActiveTab('orders');
    openOrderStatus(id);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white dark:bg-app-surface border border-gray-100 dark:border-app-border text-gray-900 dark:text-app-text rounded-3xl p-6 shadow-2xl text-center animate-in zoom-in-95 duration-200">
        
        {/* Animated Checkmark Icon */}
        <div className="w-16 h-16 mx-auto rounded-full bg-brand-100 dark:bg-brand-950/60 text-brand-700 dark:text-brand-400 flex items-center justify-center mb-4">
          <CheckCircle2 className="w-10 h-10 stroke-[2.5]" />
        </div>

        {/* Title */}
        <h3 className="text-xl font-black text-gray-900 dark:text-white leading-snug">
          {lang === 'uz' ? 'Buyurtma yuborildi!' : 'Заказ отправлен!'}
        </h3>
        <p className="text-xs text-gray-500 dark:text-app-muted mt-1">
          {lang === 'uz' ? 'Buyurtma raqami:' : 'Номер заказа:'} <span className="font-bold text-gray-900 dark:text-white">{order.id}</span>
        </p>

        {/* Key Info Card */}
        <div className="mt-4 p-3.5 bg-gray-50 dark:bg-app-raised/80 rounded-2xl border border-gray-100 dark:border-app-border/60 text-left space-y-2.5">
          <div className="flex items-center space-x-2.5 text-xs">
            <Clock className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0" />
            <div>
              <span className="text-gray-500 dark:text-app-muted">{order.deliveryType === 'pickup' ? (lang === 'uz' ? 'Tayyor bo\'ladi:' : 'Будет готов:') : (lang === 'uz' ? 'Yetib kelish vaqti:' : 'Время доставки:')} </span>
              <span className="font-bold text-gray-900 dark:text-white">{order.eta}</span>
            </div>
          </div>

          <div className="flex items-center space-x-2.5 text-xs">
            <MapPin className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0" />
            <div className="truncate">
              <span className="text-gray-500 dark:text-app-muted">{order.deliveryType === 'pickup' ? (lang === 'uz' ? 'Restoran:' : 'Ресторан:') : (lang === 'uz' ? 'Manzil:' : 'Адрес:')} </span>
              <span className="font-bold text-gray-900 dark:text-white truncate">{order.address}</span>
            </div>
          </div>

          {earnedCoins > 0 && (
            <div className="flex items-center space-x-2.5 text-xs text-amber-600 dark:text-amber-400 font-bold bg-amber-50 dark:bg-amber-950/40 p-2 rounded-xl">
              <Coins className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>
                {lang === 'uz'
                  ? `+${formatSum(earnedCoins)} J-Coins buyurtma yetkazilgach hisobingizga tushadi`
                  : `+${formatSum(earnedCoins)} J-Coins поступят после доставки заказа`}
              </span>
            </div>
          )}
        </div>

        {/* Action Button */}
        <button
          onClick={handleTrack}
          className="mt-5 w-full min-h-11 py-3.5 rounded-2xl bg-brand-700 hover:bg-brand-800 active:scale-98 transition-all text-white font-extrabold text-sm shadow-md shadow-brand-700/20 flex items-center justify-center space-x-2"
        >
          <span>{lang === 'uz' ? 'Buyurtmani kuzatish' : 'Отслеживать заказ'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

      </div>
    </div>
  );
};
