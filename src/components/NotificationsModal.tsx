import React from 'react';
import { X, Sparkles, Tag, Clock } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const NotificationsModal: React.FC = () => {
  const { isNotificationsOpen, setIsNotificationsOpen, lang } = useApp();

  if (!isNotificationsOpen) return null;

  const notifications = [
    {
      id: 'n1',
      titleUz: '🎉 Jangoo ilovasida 10% keshbek!',
      titleRu: '🎉 Кэшбэк 10% в приложении Jangoo!',
      descUz: 'Barcha yangi mahsulotlarga J-Coins orqali keshbek beriladi.',
      descRu: 'На все новые блюда начисляется кэшбэк баллами J-Coins.',
      time: '10 daqiqa oldin',
      icon: Sparkles,
      color: 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
    },
    {
      id: 'n2',
      titleUz: '🍔 Yangi Chizzi seriyasi start oldi!',
      titleRu: '🍔 Новая серия Чиззи уже доступна!',
      descUz: 'Haqiqiy erigan Cheddar pishloqli lavash va burgerlarni tatib ko\'ring.',
      descRu: 'Попробуйте фирменный лаваш и бургеры с тающим сыром Чеддер.',
      time: 'Bugun, 08:30',
      icon: Tag,
      color: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
    },
    {
      id: 'n3',
      titleUz: '⚡ Tezkor yetkazish kafolati',
      titleRu: '⚡ Гарантия быстрой доставки',
      descUz: 'Buyurtmangiz 30 daqiqa ichida yetib keladi.',
      descRu: 'Ваш заказ прибудет в течение 30 минут.',
      time: 'Kecha',
      icon: Clock,
      color: 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400'
    }
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="absolute inset-0" onClick={() => setIsNotificationsOpen(false)} />
      
      <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 border border-gray-100 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
        <div className="p-4 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-extrabold text-base text-gray-900 dark:text-white">
            {lang === 'uz' ? 'Bildirishnomalar' : 'Уведомления'}
          </h3>
          <button
            onClick={() => setIsNotificationsOpen(false)}
            className="w-8 h-8 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3">
          {notifications.map(item => {
            const Icon = item.icon;
            return (
              <div key={item.id} className="p-3.5 rounded-2xl bg-gray-50 dark:bg-slate-800/70 border border-gray-100 dark:border-slate-700/60 flex items-start space-x-3">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <h4 className="text-xs font-bold text-gray-900 dark:text-white">
                    {lang === 'uz' ? item.titleUz : item.titleRu}
                  </h4>
                  <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {lang === 'uz' ? item.descUz : item.descRu}
                  </p>
                  <span className="text-[10px] text-gray-400 dark:text-slate-500 mt-2 block font-medium">
                    {item.time}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
