import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { CheckCircle2, Clock, MapPin, Coins, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Order } from '../types';

interface OrderSuccessModalProps {
  order: Order | null;
  onClose: () => void;
}

export const OrderSuccessModal: React.FC<OrderSuccessModalProps> = ({ order, onClose }) => {
  const { lang, setActiveTab } = useApp();

  useEffect(() => {
    if (order) {
      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 }
        });
      } catch (e) {}
    }
  }, [order]);

  if (!order) return null;

  const earnedCoins = Math.round(order.total * 0.05);

  const handleTrack = () => {
    onClose();
    setActiveTab('orders');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 text-gray-900 dark:text-slate-100 rounded-3xl p-6 shadow-2xl text-center animate-in zoom-in-95 duration-200">
        
        {/* Animated Checkmark Icon */}
        <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
          <CheckCircle2 className="w-10 h-10 stroke-[2.5]" />
        </div>

        {/* Title */}
        <h3 className="text-xl font-black text-gray-900 dark:text-white leading-snug">
          {lang === 'uz' ? 'Buyurtma qabul qilindi!' : 'Заказ принят!'}
        </h3>
        <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">
          {lang === 'uz' ? 'Buyurtma raqami:' : 'Номер заказа:'} <span className="font-bold text-gray-900 dark:text-white">{order.id}</span>
        </p>

        {/* Key Info Card */}
        <div className="mt-4 p-3.5 bg-gray-50 dark:bg-slate-800/80 rounded-2xl border border-gray-100 dark:border-slate-700/60 text-left space-y-2.5">
          <div className="flex items-center space-x-2.5 text-xs">
            <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <span className="text-gray-500 dark:text-slate-400">{lang === 'uz' ? 'Yetib kelish vaqti:' : 'Время доставки:'} </span>
              <span className="font-bold text-gray-900 dark:text-white">{order.eta}</span>
            </div>
          </div>

          <div className="flex items-center space-x-2.5 text-xs">
            <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div className="truncate">
              <span className="text-gray-500 dark:text-slate-400">{lang === 'uz' ? 'Manzil:' : 'Адрес:'} </span>
              <span className="font-bold text-gray-900 dark:text-white truncate">{order.address}</span>
            </div>
          </div>

          <div className="flex items-center space-x-2.5 text-xs text-amber-600 dark:text-amber-400 font-bold bg-amber-50 dark:bg-amber-950/40 p-2 rounded-xl">
            <Coins className="w-4 h-4 text-amber-500 shrink-0" />
            <span>+{earnedCoins.toLocaleString()} J-Coins hisobingizga qo'shildi!</span>
          </div>
        </div>

        {/* Action Button */}
        <button
          onClick={handleTrack}
          className="mt-5 w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-98 transition-all text-white font-extrabold text-sm shadow-md shadow-emerald-700/20 flex items-center justify-center space-x-2"
        >
          <span>{lang === 'uz' ? 'Buyurtmani kuzatish' : 'Отслеживать заказ'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

      </div>
    </div>
  );
};
