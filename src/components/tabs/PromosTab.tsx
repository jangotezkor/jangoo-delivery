import React, { useState } from 'react';
import { Copy, Check, Sparkles, Gift } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const PromosTab: React.FC = () => {
  const { lang, setActiveTab, promoCodes, appSettings } = useApp();
  const uz = lang === 'uz';
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Strictly dynamic active promos from database
  const activeDynamicPromos = promoCodes.filter(p => p.isActive);

  const gradients = [
    'from-brand-500 to-green-700',
    'from-blue-600 to-indigo-700',
    'from-amber-500 to-orange-600',
    'from-purple-600 to-violet-800',
    'from-rose-500 to-pink-700'
  ];

  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <div className="p-4 pb-28 space-y-4 bg-gray-50 dark:bg-app-bg text-gray-900 dark:text-app-text min-h-screen transition-colors">
      <div className="flex items-center space-x-2">
        <Sparkles className="w-5 h-5 text-amber-700 dark:text-amber-400" />
        <h2 className="text-xl font-black text-gray-900 dark:text-white">
          {lang === 'uz' ? 'Aksiyalar va Maxsus Takliflar' : 'Акции и Спецпредложения'}
        </h2>
      </div>

      {/* Dynamic Promos Cards */}
      <div className="space-y-3.5">
        {activeDynamicPromos.length === 0 ? (
          <div className="text-center py-12 px-4 bg-white dark:bg-app-surface rounded-3xl border border-gray-100 dark:border-app-border">
            <Gift className="w-12 h-12 text-gray-300 dark:text-gray-500 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-gray-800 dark:text-white">
              {lang === 'uz' ? 'Hozircha faol promokodlar yo\'q' : 'Пока нет активных промокодов'}
            </h3>
            <p className="text-xs text-gray-500 dark:text-app-muted mt-1">
              {lang === 'uz' ? 'Yangi aksiyalar tez orada e\'lon qilinadi' : 'Новые акции появятся в ближайшее время'}
            </p>
          </div>
        ) : (
          activeDynamicPromos.map((dp, idx) => {
            const gradient = gradients[idx % gradients.length];
            const discountLabel = dp.discountType === 'percentage' 
              ? (uz ? `${dp.discountValue}% chegirma` : `Скидка ${dp.discountValue}%`)
              : (uz ? `${dp.discountValue.toLocaleString('ru-RU')} so'm chegirma` : `Скидка ${dp.discountValue.toLocaleString('ru-RU')} сум`);
            const expiresAt = (dp as any).expiresAt as string | undefined;

            return (
              <div
                key={dp.id}
                className="bg-white dark:bg-app-surface rounded-3xl overflow-hidden border border-gray-100 dark:border-app-border shadow-xs flex flex-col transition-colors"
              >
                {/* Gradient Banner Header */}
                <div className={`p-4 bg-gradient-to-r ${gradient} text-white flex items-center justify-between`}>
                  <div>
                    <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-xs">
                      {dp.discountType === 'percentage' ? (uz ? 'Foizli chegirma' : 'Скидка в процентах') : (uz ? 'Vaucher' : 'Ваучер')}
                    </span>
                    <h3 className="text-lg font-black mt-1 leading-snug">
                      {discountLabel}
                    </h3>
                  </div>
                  <Gift className="w-8 h-8 text-white/80" />
                </div>

                {/* Content & Copy button */}
                <div className="p-4 space-y-3">
                  <div>
                    <h4 className="text-sm font-bold text-gray-900 dark:text-white">
                      {dp.descriptionUz}
                    </h4>
                    <p className="text-xs text-gray-500 dark:text-app-muted mt-1 leading-relaxed">
                      {lang === 'uz' 
                        ? `Minimal buyurtma: ${dp.minOrderAmount.toLocaleString('ru-RU')} so'm` 
                        : `Минимальный заказ: ${dp.minOrderAmount.toLocaleString('ru-RU')} сум`}
                    </p>
                    <span className="text-xs text-gray-400 dark:text-gray-400 font-medium block mt-1">
                      {expiresAt
                        ? (uz ? `Amal qiladi: ${expiresAt} gacha` : `Действует до: ${expiresAt}`)
                        : (uz ? 'Muddatsiz' : 'Бессрочно')}
                      {(dp as any).oncePerUser ? (uz ? ' • bir marta' : ' • один раз') : ''}
                    </span>
                  </div>

                  {/* Coupon Box */}
                  <div className="flex items-center justify-between p-2 bg-gray-50 dark:bg-app-raised/80 rounded-2xl border border-dashed border-gray-300 dark:border-app-border">
                    <span className="font-mono font-bold text-sm text-gray-800 dark:text-white tracking-wider px-2">
                      {dp.code}
                    </span>
                    <button
                      onClick={() => handleCopy(dp.code)}
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-app-hover border border-gray-200 dark:border-app-border text-xs font-bold text-gray-700 dark:text-app-text hover:text-brand-700 dark:hover:text-brand-400 flex items-center space-x-1 shadow-2xs active:scale-95 transition-all"
                    >
                      {copiedCode === dp.code ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400" />
                          <span className="text-brand-700 dark:text-brand-400">{uz ? 'Nusxa olindi!' : 'Скопировано!'}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>{lang === 'uz' ? 'Nusxa olish' : 'Копировать'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Loyalty Coins Rules Banner */}
      <div className="p-4 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/40 dark:to-orange-950/30 border border-amber-200/80 dark:border-amber-800/60 rounded-3xl space-y-2">
        <div className="flex items-center space-x-2 text-amber-900 dark:text-amber-200">
          <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <h4 className="font-bold text-sm">
            {uz ? 'J-Coins qanday ishlaydi?' : 'Как работают J-Coins?'}
          </h4>
        </div>
        <p className="text-xs text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
          {uz
            ? `Har bir yetkazilgan buyurtmadan ${appSettings.cashbackPercent ?? 5}% J-Coins keshbek hisobingizga tushadi (taomlar summasidan). 1 J-Coin = 1 so'm. Keyingi buyurtmada taomlar summasining 30% gacha (bir buyurtmada ko'pi bilan 10 000) J-Coins bilan to'lashingiz mumkin.`
            : `С каждого доставленного заказа на счёт поступает ${appSettings.cashbackPercent ?? 5}% J-Coins (от стоимости блюд). 1 J-Coin = 1 сум. В следующем заказе J-Coins можно оплатить до 30% стоимости блюд (не более 10 000 за заказ).`}
        </p>
        <button
          onClick={() => setActiveTab('menu')}
          className="mt-2 text-xs font-bold text-brand-700 dark:text-brand-400 hover:underline inline-block"
        >
          {uz ? 'Hozir buyurtma berish →' : 'Заказать сейчас →'}
        </button>
      </div>
    </div>
  );
};
