import React, { useState } from 'react';
import { useBackLayer } from '../hooks/useBackStack';
import { X, ArrowRight, CheckCircle2, Bike, Utensils, Coins, CreditCard } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useLoyaltyEnabled } from '../hooks/useLoyalty';

export const OnboardingModal: React.FC = () => {
  const { isOnboardingOpen, setIsOnboardingOpen, lang } = useApp();
  const [step, setStep] = useState(0);
  const loyalty = useLoyaltyEnabled();

  // System back / Escape / Telegram BackButton close this modal
  useBackLayer(isOnboardingOpen, () => { setIsOnboardingOpen(false); setStep(0); });

  if (!isOnboardingOpen) return null;

  const slides = [
    {
      icon: Utensils,
      emoji: '🍔',
      color: 'from-brand-500 to-brand-600',
      titleUz: "Buvayda tumanidagi eng mazali taomlar",
      titleRu: 'Самые вкусные блюда Бувайдинского района',
      descUz: "Lavash, chizzi burger va shaurmalarni restoranlarimizdan buyurtma qiling.",
      descRu: 'Выбирайте сочные лаваши, чиззи бургеры и шаурму из наших ресторанов.',
    },
    {
      icon: Bike,
      emoji: '🛵',
      color: 'from-[#2680eb] to-indigo-600',
      titleUz: '30 daqiqada tezkor yetkazib berish',
      titleRu: 'Быстрая доставка за 30 минут',
      descUz: "Kuryer eshigingizgacha olib keladi, buyurtmani jonli kuzatasiz.",
      descRu: 'Наши курьеры доставят заказ прямо до вашей двери, а вы сможете отслеживать статус в реальном времени.',
    },
    loyalty ? {
      icon: Coins,
      emoji: '🪙',
      color: 'from-amber-500 to-orange-600',
      titleUz: "5% J-Coins keshbek va oson to'lov",
      titleRu: '5% кешбэк J-Coins и удобная оплата',
      descUz: "Click, Payme yoki naqd to'lang, har xariddan J-Coins yig'ing.",
      descRu: 'Оплачивайте через Google Pay, Click, Payme или наличными и копите бонусы J-Coins с каждой покупки.',
    } : {
      icon: CreditCard,
      emoji: '💳',
      color: 'from-amber-500 to-orange-600',
      titleUz: "Oson to'lov",
      titleRu: 'Удобная оплата',
      descUz: "Savatda o'zingizga qulay to'lov usulini tanlang.",
      descRu: 'Выберите удобный способ оплаты в корзине.',
    }
  ];

  const current = slides[step];
  const Icon = current.icon;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-sm bg-white dark:bg-app-surface rounded-3xl shadow-2xl border border-gray-100 dark:border-app-border overflow-hidden p-6 text-center space-y-5">
        <button
          type="button"
          onClick={() => { setIsOnboardingOpen(false); setStep(0); }}
          className="absolute top-4 right-4 text-xs font-bold text-gray-400 hover:text-gray-700 dark:hover:text-white flex items-center space-x-1"
        >
          <span>{lang === 'uz' ? "O'tkazish" : 'Пропустить'}</span>
          <X className="w-4 h-4" />
        </button>

        <div className={`w-24 h-24 mx-auto rounded-3xl bg-gradient-to-br ${current.color} text-white flex items-center justify-center shadow-xl mt-2`}>
          <Icon className="w-11 h-11" />
        </div>

        <div className="space-y-2">
          <h3 className="text-xl font-black text-gray-900 dark:text-app-text leading-snug">
            {current.emoji} {lang === 'uz' ? current.titleUz : current.titleRu}
          </h3>
          <p className="text-xs text-gray-600 dark:text-app-muted leading-relaxed">
            {lang === 'uz' ? current.descUz : current.descRu}
          </p>
        </div>

        {/* Dots Indicator */}
        <div className="flex items-center justify-center space-x-2">
          {slides.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setStep(i)}
              className={`h-2 rounded-full transition-all ${
                i === step ? 'w-7 bg-brand-500' : 'w-2 bg-gray-300 dark:bg-app-raised'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            if (step < slides.length - 1) {
              setStep(step + 1);
            } else {
              setIsOnboardingOpen(false);
              setStep(0);
            }
          }}
          className="w-full py-3.5 bg-brand-500 hover:bg-[#6ab835] text-white font-bold text-sm rounded-2xl shadow-lg shadow-brand-500/30 flex items-center justify-center space-x-2 active:scale-95 transition-all"
        >
          {step < slides.length - 1 ? (
            <>
              <span>{lang === 'uz' ? 'Keyingisi' : 'Далее'}</span>
              <ArrowRight className="w-4 h-4" />
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>{lang === 'uz' ? 'Boshlash (Menyuga)' : 'Начать'}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
