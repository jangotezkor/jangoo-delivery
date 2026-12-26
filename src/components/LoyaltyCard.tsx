import React, { useState } from 'react';
import { Coins, Sparkles, Edit3, X, Check } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTelegram } from '../hooks/useTelegram';

export const LoyaltyCard: React.FC = () => {
  const { 
    lang, 
    user, 
    setActiveTab, 
    appSettings, 
    updateAppSettings, 
    isAdminLoggedIn, 
    isLiveEditMode 
  } = useApp();
  const { isInsideTelegram } = useTelegram();

  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(appSettings.welcomeTitleUz || 'Salom, Mijoz! ✨');
  const [draftSubtitle, setDraftSubtitle] = useState(appSettings.welcomeSubtitleUz || "J-coins to'plang va har bir buyurtmadan 5% keshbek oling!");
  const [draftCashback, setDraftCashback] = useState(appSettings.cashbackPercent || 5);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await updateAppSettings({
      welcomeTitleUz: draftTitle,
      welcomeSubtitleUz: draftSubtitle,
      cashbackPercent: Number(draftCashback)
    });
    if (!result.ok) return;
    setIsEditing(false);
  };

  const titleText = isInsideTelegram || user.firstName 
    ? (lang === 'uz' ? `Salom, ${user.firstName}!` : `Привет, ${user.firstName}!`)
    : (appSettings.welcomeTitleUz || (lang === 'uz' ? 'Salom, Mijoz! ✨' : 'Привет, Друг! ✨'));

  const subtitleText = appSettings.welcomeSubtitleUz || (
    lang === 'uz' 
      ? `J-coins to'plang va har bir buyurtmadan ${appSettings.cashbackPercent || 5}% keshbek oling!` 
      : `Копите J-coins и получайте ${appSettings.cashbackPercent || 5}% кэшбэка с каждого заказа!`
  );

  return (
    <div className="px-4 py-2 bg-white dark:bg-app-bg transition-colors">
      <div className={`p-3.5 bg-gray-50 dark:bg-app-surface border rounded-2xl flex items-center justify-between relative transition-all ${
        isAdminLoggedIn && isLiveEditMode ? 'border-purple-400 dark:border-purple-600 ring-2 ring-purple-500/20' : 'border-gray-200/80 dark:border-app-border'
      }`}>
        <div className="flex-1 pr-3">
          <div className="flex items-center space-x-1.5">
            <h4 className="text-sm font-bold text-gray-900 dark:text-white leading-snug">
              {titleText}
            </h4>
            <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
            
            {/* Admin Live In-Place Edit Trigger */}
            {isAdminLoggedIn && isLiveEditMode && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="px-2 py-0.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center space-x-1 ml-2 active:scale-95 transition-all shadow-xs"
                title="Salomlashish va keshbek matnini o'zgartirish"
              >
                <Edit3 className="w-3 h-3" />
                <span>Tahrirlash</span>
              </button>
            )}
          </div>
          <p className="text-xs text-gray-500 dark:text-app-muted leading-snug mt-1">
            {subtitleText}
          </p>
        </div>

        {/* Action Button / Coins Badge */}
        {user.coins > 0 ? (
          <button
            onClick={() => setActiveTab('profile')}
            className="flex items-center space-x-1.5 px-3 py-2 bg-brand-500 hover:bg-brand-600 active:scale-95 transition-all text-white rounded-xl shadow-xs font-bold text-xs shrink-0"
          >
            <Coins className="w-3.5 h-3.5 text-amber-200" />
            <span>{user.coins.toLocaleString('ru-RU')} J</span>
          </button>
        ) : (
          <button
            onClick={() => setActiveTab('profile')}
            className="px-4 py-2 bg-brand-500 hover:bg-brand-600 active:scale-95 transition-all text-white rounded-xl shadow-xs font-bold text-xs shrink-0"
          >
            {lang === 'uz' ? 'Kirish' : 'Войти'}
          </button>
        )}
      </div>

      {/* Quick In-Place Greeting & Loyalty Edit Modal */}
      {isEditing && (
        <div 
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-md bg-white dark:bg-app-surface rounded-3xl shadow-2xl border border-purple-300 dark:border-purple-800 p-5 space-y-4 max-h-[90vh] overflow-y-auto text-gray-900 dark:text-white">
            
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-app-border pb-3">
              <div className="flex items-center space-x-2">
                <Sparkles className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-sm">✏️ Salomlashish & Keshbekni Tahrirlash</h3>
              </div>
              <button 
                type="button"
                onClick={() => setIsEditing(false)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Salomlashish Sarlavhasi:
                </label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Keshbek Taklifi Matni:
                </label>
                <textarea
                  rows={2}
                  value={draftSubtitle}
                  onChange={(e) => setDraftSubtitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Keshbek Foizi (%):
                </label>
                <input
                  type="number"
                  value={draftCashback}
                  onChange={(e) => setDraftCashback(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                  required
                />
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-app-border flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-3.5 py-2 bg-gray-100 dark:bg-app-raised rounded-xl font-bold text-xs"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-md active:scale-95 flex items-center space-x-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Saqlash</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
