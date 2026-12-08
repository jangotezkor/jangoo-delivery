import React, { useState } from 'react';
import { 
  User, 
  Coins, 
  MapPin, 
  Globe, 
  Phone, 
  Headphones, 
  ShieldCheck, 
  ChevronRight,
  ExternalLink,
  Gift,
  LogOut,
  CheckCircle2,
  Sparkles,
  Sun,
  Moon,
  CreditCard,
  Plus,
  Trash2,
  X,
  Heart,
  BookOpen
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useTelegram } from '../../hooks/useTelegram';

export const ProfileTab: React.FC = () => {
  const { 
    user, 
    lang, 
    setLang, 
    theme,
    toggleTheme,
    setIsAddressModalOpen, 
    isUserAuthenticated,
    setIsAuthModalOpen,
    appSettings,
    logoutUser,
    savedCards,
    addSavedCard,
    deleteSavedCard,
    setIsFavoritesOpen,
    favoriteProductIds,
    favoriteBranchIds,
    setIsOnboardingOpen,
    isAdminLoggedIn,
    setCurrentRole,
    isLiveEditMode,
    setIsLiveEditMode,
    logoutToCustomer
  } = useApp();
  const { isInsideTelegram, hapticImpact } = useTelegram();

  const [isCardsModalOpen, setIsCardsModalOpen] = useState(false);
  const [newCardNumber, setNewCardNumber] = useState('');
  const [newCardExpire, setNewCardExpire] = useState('');
  const [showAddCardForm, setShowAddCardForm] = useState(false);

  const handleAddCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (newCardNumber.length < 16) return;
    const clean = newCardNumber.replace(/\D/g, '');
    const brand = clean.startsWith('8600') ? 'Uzcard' : clean.startsWith('9860') ? 'Humo' : 'Visa';
    addSavedCard({
      brand,
      number: `${clean.slice(0, 4)} •••• •••• ${clean.slice(-4)}`,
      expire: newCardExpire || '12/28',
      isDefault: false
    });
    setNewCardNumber('');
    setNewCardExpire('');
    setShowAddCardForm(false);
    hapticImpact('heavy');
  };

  const handleDeleteCard = (id: string) => {
    deleteSavedCard(id);
    hapticImpact('light');
  };

  return (
    <div className="p-4 pb-28 space-y-4 bg-gray-50 dark:bg-slate-950 text-gray-900 dark:text-slate-100 min-h-screen transition-colors">
      <h2 className="text-xl font-black text-gray-900 dark:text-white">
        {lang === 'uz' ? "Mening profilim" : "Мой профиль"}
      </h2>

      {/* Auth Banner if not authenticated */}
      {!isUserAuthenticated && (
        <div className="p-4 bg-gradient-to-r from-emerald-600 to-green-700 text-white rounded-3xl shadow-lg relative overflow-hidden">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <div className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 font-black text-[10px]">
                <Gift className="w-3 h-3" />
                <span>+10 000 J-Coins Sovg'a</span>
              </div>
              <h3 className="font-black text-base leading-tight mt-1">
                {lang === 'uz' ? "Ro'yxatdan o'ting va bonus oling!" : 'Зарегистрируйтесь и получите бонус!'}
              </h3>
              <p className="text-[11px] text-emerald-100 max-w-xs leading-relaxed">
                {lang === 'uz' 
                  ? "Telefon raqamingiz orqali 30 soniyada ro'yxatdan o'ting va hisobingizga 10 000 so'm qo'shiladi."
                  : 'Войдите за 30 секунд по номеру телефона и получите 10 000 бонусов.'}
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center text-xl shrink-0">
              🎁
            </div>
          </div>

          <button
            onClick={() => setIsAuthModalOpen(true)}
            className="mt-3.5 w-full py-2.5 rounded-xl bg-white text-emerald-800 font-extrabold text-xs shadow-md hover:bg-emerald-50 active:scale-98 transition-all flex items-center justify-center space-x-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>{lang === 'uz' ? "Ro'yxatdan o'tish / Kirish" : 'Войти / Зарегистрироваться'}</span>
          </button>
        </div>
      )}

      {/* User Card */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 border border-gray-100 dark:border-slate-800 shadow-xs flex items-center justify-between transition-colors">
        <div className="flex items-center space-x-3.5 truncate">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-500 to-green-600 text-white flex items-center justify-center font-black text-xl shadow-md shadow-emerald-600/20 shrink-0">
            {user.firstName ? user.firstName[0].toUpperCase() : <User className="w-6 h-6" />}
          </div>
          <div className="truncate">
            <div className="flex items-center space-x-1.5">
              <h3 className="font-extrabold text-base text-gray-900 dark:text-white truncate">
                {user.firstName} {user.lastName || ''}
              </h3>
              {isUserAuthenticated && (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              {isInsideTelegram && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-sky-100 text-sky-700">
                  Telegram
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 dark:text-slate-400 font-medium mt-0.5">{user.phone}</p>
            {isUserAuthenticated ? (
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full inline-block mt-0.5">
                {lang === 'uz' ? 'Tasdiqlangan mijoz' : 'Верифицированный клиент'}
              </span>
            ) : (
              <span className="text-[10px] font-semibold text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full inline-block mt-0.5">
                {lang === 'uz' ? 'Mehmon' : 'Гость'}
              </span>
            )}
          </div>
        </div>

        {isUserAuthenticated && (
          <button
            onClick={logoutUser}
            title={lang === 'uz' ? 'Chiqish' : 'Выйти'}
            className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 dark:hover:text-red-400 text-gray-500 dark:text-slate-400 flex items-center justify-center transition-colors shrink-0 ml-2"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Super Admin & DevOps Center (Faqat 'jangoenter' logini bilan kirilganda ko'rinadi) */}
      {isAdminLoggedIn && (
        <div className="p-4 rounded-3xl bg-gradient-to-r from-purple-900 via-indigo-950 to-slate-900 border-2 border-purple-500/50 shadow-xl text-white space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-3 h-3 rounded-full bg-emerald-400 animate-ping" />
              <span className="font-black text-xs text-purple-300 uppercase tracking-wider">
                👑 Super Admin & DevOps Faol
              </span>
            </div>
            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-purple-500/30 text-purple-200 border border-purple-400/30">
              To'liq Huquqlar
            </span>
          </div>

          <p className="text-[11px] text-purple-200/90 leading-snug">
            Siz <b>jangoenter</b> logini bilan kirdingiz. Har qanday taom, kategoriya, banner, buyurtma va sozlamalarni bevosita boshqarishingiz mumkin.
          </p>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCurrentRole('admin')}
              className="py-2.5 px-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black text-xs shadow-md active:scale-95 transition-all flex items-center justify-center space-x-1.5"
            >
              <span>🚀 Admin Portali</span>
            </button>
            
            <button
              type="button"
              onClick={() => setIsLiveEditMode(!isLiveEditMode)}
              className={`py-2.5 px-3 rounded-xl font-black text-xs active:scale-95 transition-all flex items-center justify-center space-x-1.5 border ${
                isLiveEditMode 
                  ? 'bg-emerald-600 text-white border-emerald-500 shadow-md' 
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
            >
              <span>{isLiveEditMode ? '🟢 Jonli Tahrir: ON' : '⚪ Jonli Tahrir: OFF'}</span>
            </button>
          </div>

          <div className="pt-2 border-t border-purple-800/60 flex justify-between items-center text-[11px]">
            <span className="text-purple-300">Admin rejimidan chiqish:</span>
            <button
              type="button"
              onClick={logoutToCustomer}
              className="text-red-400 hover:text-red-300 font-bold hover:underline"
            >
              Oddiy mijozga o'tish &rarr;
            </button>
          </div>
        </div>
      )}

      {/* J-Coins Tezkor Balance Card (Gamification & Retention) */}
      <div className="p-5 bg-gradient-to-br from-emerald-800 via-emerald-900 to-green-950 text-white rounded-3xl shadow-xl relative overflow-hidden border border-emerald-500/30">
        <div className="absolute right-0 top-0 bottom-0 w-36 bg-emerald-500/20 rounded-full blur-2xl pointer-events-none" />
        
        <div className="relative z-10 flex items-center justify-between">
          <div>
            <div className="flex items-center space-x-1.5 text-xs text-emerald-200 font-extrabold uppercase tracking-wider">
              <Coins className="w-4 h-4 text-amber-400" />
              <span>Jangoo Keshbek & Coins</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-gray-900 font-black text-[10px] ml-1">
                ⭐ {user.coins > 15000 ? "Oltin Gurman" : "Kumush Gurman"}
              </span>
            </div>
            <div className="mt-2 flex items-baseline space-x-2">
              <span className="text-3xl font-black text-amber-400 tracking-tight">
                {user.coins.toLocaleString()}
              </span>
              <span className="text-xs font-bold text-emerald-200">J-Coins (1 Coin = 1 so'm)</span>
            </div>
            <p className="text-[11px] text-emerald-100/90 mt-1.5 font-medium">
              Har bir buyurtmangizdan {appSettings.cashbackPercent || 5}% keshbek to'planadi. Buyurtma berishda sarflang!
            </p>
          </div>

          <div className="w-13 h-13 rounded-2xl bg-amber-400/20 backdrop-blur-md flex items-center justify-center text-3xl border border-amber-300/40 shadow-inner">
            🪙
          </div>
        </div>
      </div>

      {/* Settings & Links Section */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-xs divide-y divide-gray-100 dark:divide-slate-800 overflow-hidden transition-colors">
        
        {/* Delivery Addresses */}
        <div 
          onClick={() => setIsAddressModalOpen(true)}
          className="p-3.5 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Yetkazish manzillari" : "Адреса доставки"}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">
                {user.savedAddresses.length} ta manzil saqlangan
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400 dark:text-slate-500" />
        </div>

        {/* Payment Methods & Cards */}
        <div 
          onClick={() => setIsCardsModalOpen(true)}
          className="p-3.5 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "To'lov usullari va kartalar" : "Способы оплаты и карты"}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">
                Google Pay, Uzcard, Humo, Click ({savedCards.length} ta faol)
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400 dark:text-slate-500" />
        </div>

        {/* Favorites (Sevimlilar) */}
        <div 
          onClick={() => setIsFavoritesOpen(true)}
          className="p-3.5 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-500 flex items-center justify-center">
              <Heart className="w-4 h-4 fill-rose-500" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Sevimli taomlar va filiallar" : "Избранные блюда и филиалы"}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">
                {favoriteProductIds.length} ta taom &bull; {favoriteBranchIds.length} ta filial
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400 dark:text-slate-500" />
        </div>

        {/* Onboarding / Welcome Tour */}
        <div 
          onClick={() => setIsOnboardingOpen(true)}
          className="p-3.5 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#7AC943] flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Ilova imkoniyatlari (Qo'llanma)" : "Возможности приложения"}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">
                Jangoo Buvayda tizimi bilan tanishuv slaydlari
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400 dark:text-slate-500" />
        </div>

        {/* Language switch */}
        <div className="p-3.5 flex items-center justify-between border-b border-gray-100 dark:border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Ilova tili" : "Язык приложения"}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">
                {lang === 'uz' ? "O'zbekcha" : "Русский"}
              </p>
            </div>
          </div>

          <div className="flex space-x-1 bg-gray-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              onClick={() => setLang('uz')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                lang === 'uz' ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-400 shadow-2xs' : 'text-gray-500 dark:text-gray-400'
              }`}
            >
              UZ
            </button>
            <button
              onClick={() => setLang('ru')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                lang === 'ru' ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-400 shadow-2xs' : 'text-gray-500 dark:text-gray-400'
              }`}
            >
              RU
            </button>
          </div>
        </div>

        {/* Theme mode (Kun / Tun) */}
        <div className="p-3.5 flex items-center justify-between border-b border-gray-100 dark:border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Mavzu rejimi (Tun / Kun)" : "Тема оформления"}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">
                {theme === 'dark' ? (lang === 'uz' ? "Tun rejimi (Qorong'u)" : "Тёмная тема") : (lang === 'uz' ? "Kun rejimi (Yorug')" : "Светлая тема")}
              </p>
            </div>
          </div>

          <div className="flex space-x-1 bg-gray-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              onClick={() => theme !== 'light' && toggleTheme()}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center space-x-1 ${
                theme === 'light' ? 'bg-white text-amber-700 shadow-2xs' : 'text-gray-500 dark:text-gray-400'
              }`}
            >
              <Sun className="w-3 h-3" />
              <span>{lang === 'uz' ? 'Kun' : 'День'}</span>
            </button>
            <button
              onClick={() => theme !== 'dark' && toggleTheme()}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center space-x-1 ${
                theme === 'dark' ? 'bg-slate-700 text-amber-300 shadow-2xs' : 'text-gray-500 dark:text-gray-400'
              }`}
            >
              <Moon className="w-3 h-3" />
              <span>{lang === 'uz' ? 'Tun' : 'Ночь'}</span>
            </button>
          </div>
        </div>

        {/* Support Telegram */}
        <a
          href={`https://t.me/${(appSettings.supportTelegram || 'JangooSupport').replace('@', '').trim()}`}
          target="_blank"
          rel="noreferrer"
          className="p-3.5 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-slate-800/60 transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Headphones className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Qo'llab-quvvatlash xizmati" : "Служба поддержки"}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">
                {appSettings.supportTelegram || '@JangooSupport'} (Telegram)
              </p>
            </div>
          </div>
          <ExternalLink className="w-4 h-4 text-gray-400 dark:text-slate-500" />
        </a>

        {/* Call center */}
        <a
          href={`tel:${(appSettings.supportPhone || appSettings.phone || '+998712008800').replace(/[^0-9+]/g, '')}`}
          className="p-3.5 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-slate-800/60 transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Phone className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Yagona koll-markaz" : "Единый колл-центр"}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">
                {appSettings.supportPhone || appSettings.phone || '+998 (71) 200-88-00'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400 dark:text-slate-500" />
        </a>

        {/* Office Address */}
        <div className="p-3.5 flex items-center justify-between border-t border-gray-100 dark:border-slate-800/80">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Bosh ofis manzili" : "Адрес главного офиса"}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">
                {lang === 'uz' ? (appSettings.supportAddressUz || "Buvayda tumani, Yangiqo'rg'on") : (appSettings.supportAddressRu || 'Бувайдинский район, п. Янгикурган')}
              </p>
            </div>
          </div>
          <span className="text-[10px] font-bold text-gray-400">{appSettings.supportWorkingHours || '09:00 - 02:00'}</span>
        </div>

        {/* Privacy & Terms */}
        <div className="p-3.5 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Foydalanish qoidalari" : "Условия использования"}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">Maxfiylik siyosati</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400 dark:text-slate-500" />
        </div>

      </div>

      {/* App Version Footer */}
      <div className="text-center pt-4 pb-8 space-y-1">
        <p className="text-xs font-bold text-gray-400 dark:text-slate-500">Jangoo Fast Food • Buvayda</p>
        <p className="text-[11px] text-gray-400 dark:text-slate-600">v2.4.0 • 100% Halol & Tezkor</p>
      </div>

      {/* Saved Cards & Payment Methods Modal */}
      {isCardsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="relative w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-gray-100 dark:border-slate-800 p-5 space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-gray-900 dark:text-white">To'lov usullari</h3>
                  <p className="text-[10px] text-gray-400">Ulangan kartalar va hamyonlar</p>
                </div>
              </div>
              <button 
                onClick={() => setIsCardsModalOpen(false)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Cards List */}
            <div className="space-y-2">
              {savedCards.map(card => (
                <div 
                  key={card.id}
                  className="p-3 bg-gray-50 dark:bg-slate-800/80 rounded-2xl border border-gray-200 dark:border-slate-700 flex items-center justify-between"
                >
                  <div className="flex items-center space-x-2.5">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-slate-900 to-indigo-900 text-white flex items-center justify-center text-xs font-black">
                      {card.brand === 'Uzcard' ? 'UZ' : card.brand === 'Humo' ? 'HU' : 'GP'}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-gray-900 dark:text-white">{card.number}</p>
                      <p className="text-[10px] text-gray-400">{card.brand} • {card.expire}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteCard(card.id)}
                    className="p-1.5 text-gray-400 hover:text-red-500 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Add Card Button / Form */}
            {showAddCardForm ? (
              <form onSubmit={handleAddCard} className="space-y-2.5 pt-2 border-t border-gray-100 dark:border-slate-800">
                <input
                  type="text"
                  value={newCardNumber}
                  onChange={(e) => setNewCardNumber(e.target.value)}
                  placeholder="8600 0000 0000 0000"
                  maxLength={19}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs font-mono font-bold text-gray-900 dark:text-white"
                  required
                />
                <div className="flex space-x-2">
                  <input
                    type="text"
                    value={newCardExpire}
                    onChange={(e) => setNewCardExpire(e.target.value)}
                    placeholder="12/28"
                    maxLength={5}
                    className="flex-1 px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs font-mono font-bold text-gray-900 dark:text-white"
                    required
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs"
                  >
                    Saqlash
                  </button>
                </div>
              </form>
            ) : (
              <button
                onClick={() => setShowAddCardForm(true)}
                className="w-full py-2.5 border-2 border-dashed border-gray-200 dark:border-slate-700 rounded-2xl text-xs font-bold text-gray-600 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-600 transition-colors flex items-center justify-center space-x-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Yangi karta ulash</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
