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
  X,
  Heart,
  BookOpen
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useLoyaltyEnabled } from '../../hooks/useLoyalty';
import { useBackLayer } from '../../hooks/useBackStack';
import { useTelegram } from '../../hooks/useTelegram';
import { formatSum, openTelegramLink, telLink, telegramUrl } from '../../utils/format';

const PAYMENT_NAMES: Record<string, { uz: string; ru: string }> = {
  cash: { uz: 'Naqd pul', ru: 'Наличные' },
  click: { uz: 'Click', ru: 'Click' },
  payme: { uz: 'Payme', ru: 'Payme' },
  card: { uz: 'Karta (Uzcard/Humo)', ru: 'Карта (Uzcard/Humo)' },
  gpay: { uz: 'Google Pay', ru: 'Google Pay' },
};

export const ProfileTab: React.FC = () => {
  const { 
    user, 
    lang, 
    setLang, 
    theme,
    toggleTheme,
    setIsAddressModalOpen, 
    isUserAuthenticated,
    isAuthResolving,
    setIsAuthModalOpen,
    appSettings,
    logoutUser,
    setIsFavoritesOpen,
    favoriteProductIds,
    favoriteBranchIds,
    products,
    branches,
    setIsOnboardingOpen,
    setActiveTab,
    isAdminLoggedIn,
    setCurrentRole,
    isLiveEditMode,
    setIsLiveEditMode,
    logoutToCustomer
  } = useApp();
  const { isInsideTelegram } = useTelegram();

  const uz = lang === 'uz';
  const loyalty = useLoyaltyEnabled();
  const [isCardsModalOpen, setIsCardsModalOpen] = useState(false);
  const [isTermsOpen, setIsTermsOpen] = useState(false);
  // System back / Escape / Telegram BackButton close these modals first
  useBackLayer(isCardsModalOpen, () => setIsCardsModalOpen(false));
  useBackLayer(isTermsOpen, () => setIsTermsOpen(false));

  const payMethods = (appSettings.availablePaymentMethods && appSettings.availablePaymentMethods.length
    ? appSettings.availablePaymentMethods
    : ['cash']).filter(m => PAYMENT_NAMES[m]);
  const favProductsCount = favoriteProductIds.filter(id => products.some(p => p.id === id)).length;
  const favBranchesCount = favoriteBranchIds.filter(id => branches.some(b => b.id === id)).length;
  const supportPhone = appSettings.supportPhone || appSettings.phone || '+998 (71) 200-88-00';
  const supportTg = (appSettings.supportTelegram || '@Jangoo_Tezkor_bot').replace(/^@?/, '@');
  const displayName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || (isAuthResolving ? '' : uz ? 'Mehmon' : 'Гость');

  return (
    <div className="p-4 pb-28 space-y-4 bg-gray-50 dark:bg-app-bg text-gray-900 dark:text-app-text min-h-screen transition-colors">
      <h2 className="text-xl font-black text-gray-900 dark:text-white">
        {lang === 'uz' ? "Mening profilim" : "Мой профиль"}
      </h2>

      {/* Auth Banner if not authenticated */}
      {!isUserAuthenticated && !isAuthResolving && (
        <div className="p-4 bg-gradient-to-r from-brand-700 to-green-800 text-white rounded-3xl shadow-lg relative overflow-hidden">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              {loyalty && (
                <div className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 font-bold text-xs">
                  <Gift className="w-3 h-3" />
                  <span>{uz ? "+10 000 J-Coins sovg'a" : '+10 000 J-Coins в подарок'}</span>
                </div>
              )}
              <h3 className="font-black text-base leading-tight mt-1">
                {loyalty
                  ? (uz ? "Ro'yxatdan o'ting va bonus oling!" : 'Зарегистрируйтесь и получите бонус!')
                  : (uz ? "Ro'yxatdan o'ting yoki kiring" : 'Войдите или зарегистрируйтесь')}
              </h3>
              <p className="text-xs text-brand-100 max-w-xs leading-relaxed">
                {loyalty
                  ? (uz
                    ? "Telefon raqamingiz orqali kiring: hisobingizga 10 000 J-Coins qo'shiladi (1 J-Coin = 1 so'm)."
                    : 'Войдите по номеру телефона: на счёт поступят 10 000 J-Coins (1 J-Coin = 1 сум).')
                  : (uz ? 'Buyurtma berish uchun telefon raqamingiz orqali kiring.' : 'Войдите по номеру телефона, чтобы оформить заказ.')}
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center text-xl shrink-0">
              {loyalty ? '🎁' : '👋'}
            </div>
          </div>

          <button
            onClick={() => setIsAuthModalOpen(true)}
            className="mt-3.5 w-full py-2.5 rounded-xl bg-white text-brand-800 font-extrabold text-xs shadow-md hover:bg-brand-50 active:scale-98 transition-all flex items-center justify-center space-x-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            <span>{lang === 'uz' ? "Ro'yxatdan o'tish / Kirish" : 'Войти / Зарегистрироваться'}</span>
          </button>
        </div>
      )}

      {/* User Card */}
      <div className="bg-white dark:bg-app-surface rounded-3xl p-4 border border-gray-100 dark:border-app-border shadow-xs flex items-center justify-between transition-colors">
        <div className="flex items-center space-x-3.5 min-w-0 flex-1">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-brand-500 to-green-600 text-white flex items-center justify-center font-black text-xl shadow-md shadow-brand-600/20 shrink-0">
            {user.firstName ? user.firstName[0].toUpperCase() : <User className="w-6 h-6" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-1.5 min-w-0">
              <h3 className="font-extrabold text-base text-gray-900 dark:text-white truncate">
                {displayName}
              </h3>
              {isUserAuthenticated && (
                <CheckCircle2 className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0" />
              )}
              {isInsideTelegram && (
                <span className="text-xs font-bold px-1.5 py-0.5 rounded-md bg-sky-100 text-sky-700">
                  Telegram
                </span>
              )}
            </div>
            {isUserAuthenticated && user.phone && (
              <p className="text-xs text-gray-500 dark:text-app-muted font-medium mt-0.5">{user.phone}</p>
            )}
            {isUserAuthenticated ? (
              <span className="text-xs font-bold text-brand-700 dark:text-brand-400 bg-brand-50 px-2 py-0.5 rounded-full inline-block mt-0.5">
                {lang === 'uz' ? 'Tasdiqlangan mijoz' : 'Верифицированный клиент'}
              </span>
            ) : isAuthResolving ? null : (
              <span className="text-xs font-semibold text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full inline-block mt-0.5">
                {lang === 'uz' ? 'Mehmon' : 'Гость'}
              </span>
            )}
          </div>
        </div>

        {isUserAuthenticated && (
          <button
            onClick={logoutUser}
            title={lang === 'uz' ? 'Chiqish' : 'Выйти'}
            className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-app-raised hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 dark:hover:text-red-400 text-gray-500 dark:text-app-muted flex items-center justify-center transition-colors shrink-0 ml-2"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Super Admin & DevOps Center (faqat admin sessiyasida ko'rinadi) */}
      {isAdminLoggedIn && (
        <div className="p-4 rounded-3xl bg-gradient-to-r from-purple-900 via-indigo-950 to-slate-900 border-2 border-purple-500/50 shadow-xl text-white space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-3 h-3 rounded-full bg-brand-400" />
              <span className="font-bold text-xs text-purple-300 uppercase tracking-wider">
                👑 Super Admin & DevOps Faol
              </span>
            </div>
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-purple-500/30 text-purple-200 border border-purple-400/30">
              To'liq Huquqlar
            </span>
          </div>

          <p className="text-xs text-purple-200/90 leading-snug">
            Siz admin sifatida kirdingiz. Har qanday taom, kategoriya, banner, buyurtma va sozlamalarni bevosita boshqarishingiz mumkin.
          </p>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCurrentRole('admin')}
              className="py-2.5 px-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md active:scale-95 transition-all flex items-center justify-center space-x-1.5"
            >
              <span>🚀 Admin Portali</span>
            </button>
            
            <button
              type="button"
              onClick={() => setIsLiveEditMode(!isLiveEditMode)}
              className={`py-2.5 px-3 rounded-xl font-bold text-xs active:scale-95 transition-all flex items-center justify-center space-x-1.5 border ${
                isLiveEditMode 
                  ? 'bg-brand-600 text-white border-brand-500 shadow-md' 
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
            >
              <span>{isLiveEditMode ? '🟢 Jonli Tahrir: ON' : '⚪ Jonli Tahrir: OFF'}</span>
            </button>
          </div>

          <div className="pt-2 border-t border-purple-800/60 flex justify-between items-center text-xs">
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

      {/* J-Coins balance: only for signed-in users (guests have no coins) */}
      {loyalty && isUserAuthenticated && (
        <div className="p-5 bg-gradient-to-br from-brand-800 via-brand-900 to-green-950 text-white rounded-3xl shadow-xl relative overflow-hidden border border-brand-500/30">
          <div className="absolute right-0 top-0 bottom-0 w-36 bg-brand-500/20 rounded-full blur-2xl pointer-events-none" />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center space-x-1.5 text-xs text-brand-200 font-extrabold uppercase tracking-wider">
                <Coins className="w-4 h-4 text-amber-400" />
                <span>{uz ? 'JanGO keshbek' : 'Кэшбэк JanGO'}</span>
              </div>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
                <span className="text-3xl font-black text-amber-400 tracking-tight">
                  {formatSum(user.coins)}
                </span>
                <span className="text-xs font-bold text-brand-200">J-Coins {uz ? "(1 J-Coin = 1 so'm)" : '(1 J-Coin = 1 сум)'}</span>
              </div>
              <p className="text-xs text-brand-100/90 mt-1.5 font-medium">
                {uz
                  ? `Har bir yetkazilgan buyurtmadan ${appSettings.cashbackPercent ?? 5}% keshbek. Keyingi buyurtmada taomlar summasining 30% gacha to'lash mumkin.`
                  : `${appSettings.cashbackPercent ?? 5}% кэшбэка с каждого доставленного заказа. Можно оплатить до 30% стоимости блюд в следующем заказе.`}
              </p>
            </div>
            <div className="w-13 h-13 rounded-2xl bg-amber-400/20 backdrop-blur-md flex items-center justify-center text-3xl border border-amber-300/40 shadow-inner shrink-0">
              🪙
            </div>
          </div>
        </div>
      )}

      {/* Settings & Links Section */}
      <div className="bg-white dark:bg-app-surface rounded-3xl border border-gray-100 dark:border-app-border shadow-xs divide-y divide-gray-100 dark:divide-app-border overflow-hidden transition-colors">
        
        {/* Delivery Addresses */}
        <div 
          onClick={() => setIsAddressModalOpen(true)}
          className="p-3.5 flex items-center justify-between gap-3 hover:bg-gray-50 dark:hover:bg-app-raised/60 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3 min-w-0 flex-1">
            <div className="w-8 h-8 shrink-0 rounded-xl bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-400 flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0 break-words">
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Yetkazish manzillari" : "Адреса доставки"}
              </p>
              <p className="text-xs text-gray-500 dark:text-app-muted">
                {user.savedAddresses.length === 0
                  ? (uz ? "Hali manzil qo'shilmagan" : 'Адресов пока нет')
                  : (uz ? `${user.savedAddresses.length} ta manzil saqlangan` : `Сохранено адресов: ${user.savedAddresses.length}`)}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400 dark:text-gray-400" />
        </div>

        {/* Payment Methods & Cards */}
        <div 
          onClick={() => setIsCardsModalOpen(true)}
          className="p-3.5 flex items-center justify-between gap-3 hover:bg-gray-50 dark:hover:bg-app-raised/60 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3 min-w-0 flex-1">
            <div className="w-8 h-8 shrink-0 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </div>
            <div className="min-w-0 break-words">
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {uz ? "To'lov usullari" : 'Способы оплаты'}
              </p>
              <p className="text-xs text-gray-500 dark:text-app-muted">
                {payMethods.map(m => (uz ? PAYMENT_NAMES[m].uz : PAYMENT_NAMES[m].ru)).join(', ')}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400 dark:text-gray-400" />
        </div>

        {/* Favorites (Sevimlilar) */}
        <div 
          onClick={() => setIsFavoritesOpen(true)}
          className="p-3.5 flex items-center justify-between gap-3 hover:bg-gray-50 dark:hover:bg-app-raised/60 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3 min-w-0 flex-1">
            <div className="w-8 h-8 shrink-0 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-500 flex items-center justify-center">
              <Heart className="w-4 h-4 fill-rose-500" />
            </div>
            <div className="min-w-0 break-words">
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Sevimli taomlar va restoranlar" : "Избранные блюда и рестораны"}
              </p>
              <p className="text-xs text-gray-500 dark:text-app-muted">
                {uz ? `${favProductsCount} ta taom • ${favBranchesCount} ta restoran` : `Блюд: ${favProductsCount} • Ресторанов: ${favBranchesCount}`}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400 dark:text-gray-400" />
        </div>

        {/* Onboarding / Welcome Tour */}
        <div 
          onClick={() => setIsOnboardingOpen(true)}
          className="p-3.5 flex items-center justify-between gap-3 hover:bg-gray-50 dark:hover:bg-app-raised/60 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3 min-w-0 flex-1">
            <div className="w-8 h-8 shrink-0 rounded-xl bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-400 flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0 break-words">
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Ilova imkoniyatlari (Qo'llanma)" : "Возможности приложения"}
              </p>
              <p className="text-xs text-gray-500 dark:text-app-muted">
                {uz ? 'JanGO bilan qisqacha tanishuv' : 'Коротко о возможностях JanGO'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400 dark:text-gray-400" />
        </div>

        {/* Language switch */}
        <div className="p-3.5 flex items-center justify-between gap-3 border-b border-gray-100 dark:border-app-border">
          <div className="flex items-center space-x-3 min-w-0 flex-1">
            <div className="w-8 h-8 shrink-0 rounded-xl bg-blue-50 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Globe className="w-4 h-4" />
            </div>
            <div className="min-w-0 break-words">
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Ilova tili" : "Язык приложения"}
              </p>
              <p className="text-xs text-gray-500 dark:text-app-muted">
                {lang === 'uz' ? "O'zbekcha" : "Русский"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 space-x-1 bg-gray-100 dark:bg-app-raised p-1 rounded-xl">
            <button
              onClick={() => setLang('uz')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                lang === 'uz' ? 'bg-white dark:bg-app-hover text-brand-700 dark:text-brand-400 shadow-2xs' : 'text-gray-500 dark:text-gray-400'
              }`}
            >
              UZ
            </button>
            <button
              onClick={() => setLang('ru')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                lang === 'ru' ? 'bg-white dark:bg-app-hover text-brand-700 dark:text-brand-400 shadow-2xs' : 'text-gray-500 dark:text-gray-400'
              }`}
            >
              RU
            </button>
          </div>
        </div>

        {/* Theme mode (Kun / Tun) */}
        <div className="p-3.5 flex items-center justify-between gap-3 border-b border-gray-100 dark:border-app-border">
          <div className="flex items-center space-x-3 min-w-0 flex-1">
            <div className="w-8 h-8 shrink-0 rounded-xl bg-amber-50 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </div>
            <div className="min-w-0 break-words">
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Mavzu rejimi (Tun / Kun)" : "Тема оформления"}
              </p>
              <p className="text-xs text-gray-500 dark:text-app-muted">
                {theme === 'dark' ? (lang === 'uz' ? "Tun rejimi (Qorong'u)" : "Тёмная тема") : (lang === 'uz' ? "Kun rejimi (Yorug')" : "Светлая тема")}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 space-x-1 bg-gray-100 dark:bg-app-raised p-1 rounded-xl">
            <button
              onClick={() => theme !== 'light' && toggleTheme()}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center space-x-1 ${
                theme === 'light' ? 'bg-white text-amber-700 dark:text-amber-400 shadow-2xs' : 'text-gray-500 dark:text-gray-400'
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

        {/* Support Telegram (opened inside Telegram) */}
        <button
          type="button"
          onClick={() => openTelegramLink(telegramUrl(appSettings.supportTelegram))}
          className="w-full text-left p-3.5 flex items-center justify-between gap-3 hover:bg-gray-50 dark:hover:bg-app-raised/60 transition-colors"
        >
          <div className="flex items-center space-x-3 min-w-0 flex-1">
            <div className="w-8 h-8 shrink-0 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Headphones className="w-4 h-4" />
            </div>
            <div className="min-w-0 break-words">
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {uz ? "Qo'llab-quvvatlash xizmati" : 'Служба поддержки'}
              </p>
              <p className="text-xs text-gray-500 dark:text-app-muted">
                {supportTg} (Telegram)
              </p>
            </div>
          </div>
          <ExternalLink className="w-4 h-4 text-gray-400 dark:text-gray-400" />
        </button>

        {/* Call center */}
        <a
          href={telLink(supportPhone)}
          className="p-3.5 flex items-center justify-between gap-3 hover:bg-gray-50 dark:hover:bg-app-raised/60 transition-colors"
        >
          <div className="flex items-center space-x-3 min-w-0 flex-1">
            <div className="w-8 h-8 shrink-0 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Phone className="w-4 h-4" />
            </div>
            <div className="min-w-0 break-words">
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {uz ? "Qo'ng'iroq qilish" : 'Позвонить'}
              </p>
              <p className="text-xs text-gray-500 dark:text-app-muted">
                {supportPhone}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400 dark:text-gray-400" />
        </a>

        {/* Office Address */}
        <div className="p-3.5 flex items-center justify-between gap-3 border-t border-gray-100 dark:border-app-border/80">
          <div className="flex items-center space-x-3 min-w-0 flex-1">
            <div className="w-8 h-8 shrink-0 rounded-xl bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-400 flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0 break-words">
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Bosh ofis manzili" : "Адрес главного офиса"}
              </p>
              <p className="text-xs text-gray-500 dark:text-app-muted">
                {lang === 'uz' ? (appSettings.supportAddressUz || "Buvayda tumani, Yangiqo'rg'on") : (appSettings.supportAddressRu || 'Бувайдинский район, п. Янгикурган')}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-gray-400 text-right max-w-[45%]">{appSettings.supportWorkingHours || 'Har kuni 09:00–02:00'}</span>
        </div>

        {/* Privacy & Terms */}
        <div
          onClick={() => setIsTermsOpen(true)}
          className="p-3.5 flex items-center justify-between gap-3 hover:bg-gray-50 dark:hover:bg-app-raised/60 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3 min-w-0 flex-1">
            <div className="w-8 h-8 shrink-0 rounded-xl bg-gray-100 dark:bg-app-raised text-gray-600 dark:text-app-muted flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0 break-words">
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {lang === 'uz' ? "Foydalanish qoidalari" : "Условия использования"}
              </p>
              <p className="text-xs text-gray-500 dark:text-app-muted">{uz ? 'Maxfiylik siyosati' : 'Политика конфиденциальности'}</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400 dark:text-gray-400" />
        </div>

      </div>

      {/* J-Coins explainer (visible to guests too) */}
      {loyalty && (
      <div className="p-4 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/40 dark:to-orange-950/30 border border-amber-200/80 dark:border-amber-800/60 rounded-3xl space-y-2">
        <div className="flex items-center space-x-2 text-amber-900 dark:text-amber-200">
          <Sparkles className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          <h4 className="font-bold text-sm">
            {uz ? 'J-Coins qanday ishlaydi?' : 'Как работают J-Coins?'}
          </h4>
        </div>
        <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
          {uz
            ? `Har bir yetkazilgan buyurtmadan ${appSettings.cashbackPercent ?? 5}% J-Coins keshbek hisobingizga tushadi (taomlar summasidan). 1 J-Coin = 1 so'm. Keyingi buyurtmada taomlar summasining 30% gacha (bir buyurtmada ko'pi bilan 10 000) J-Coins bilan to'lashingiz mumkin.`
            : `С каждого доставленного заказа на счёт поступает ${appSettings.cashbackPercent ?? 5}% J-Coins (от стоимости блюд). 1 J-Coin = 1 сум. В следующем заказе J-Coins можно оплатить до 30% стоимости блюд (не более 10 000 за заказ).`}
        </p>
        <button
          onClick={() => setActiveTab('menu')}
          className="min-h-11 text-xs font-bold text-brand-700 dark:text-brand-400 hover:underline inline-flex items-center"
        >
          {uz ? 'Hozir buyurtma berish →' : 'Заказать сейчас →'}
        </button>
      </div>
      )}

      {/* App Version Footer */}
      <div className="text-center pt-4 pb-8 space-y-1">
        <p className="text-xs font-bold text-gray-400 dark:text-gray-400">JanGO Fast Food • Buvayda</p>
        <p className="text-xs text-gray-400 dark:text-gray-500">v2.5.0 • {uz ? '100% halol' : '100% халяль'}</p>
      </div>

      {/* Payment methods: what really works now (from the server) */}
      {isCardsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs" onClick={() => setIsCardsModalOpen(false)}>
          <div onClick={e => e.stopPropagation()} className="relative w-full max-w-sm bg-white dark:bg-app-surface rounded-3xl shadow-2xl border border-gray-100 dark:border-app-border p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-app-border pb-3">
              <h3 className="font-bold text-sm text-gray-900 dark:text-white">{uz ? "To'lov usullari" : 'Способы оплаты'}</h3>
              <button
                onClick={() => setIsCardsModalOpen(false)}
                aria-label={uz ? 'Yopish' : 'Закрыть'}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-500"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-2">
              {payMethods.map(m => (
                <div key={m} className="p-3 bg-gray-50 dark:bg-app-raised/80 rounded-2xl border border-gray-200 dark:border-app-border flex items-center space-x-2.5">
                  <CreditCard className="w-4 h-4 text-brand-700 dark:text-brand-400" />
                  <span className="text-xs font-bold text-gray-900 dark:text-white">{uz ? PAYMENT_NAMES[m].uz : PAYMENT_NAMES[m].ru}</span>
                </div>
              ))}
            </div>
            {payMethods.length === 1 && (
              <p className="text-xs text-gray-500 dark:text-app-muted">
                {uz
                  ? "Hozircha faqat naqd to'lov. Click va Payme tez orada."
                  : 'Пока только наличными. Click и Payme скоро.'}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Terms of use & privacy */}
      {isTermsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs" onClick={() => setIsTermsOpen(false)}>
          <div onClick={e => e.stopPropagation()} className="relative w-full max-w-sm max-h-[80vh] overflow-y-auto bg-white dark:bg-app-surface rounded-3xl shadow-2xl border border-gray-100 dark:border-app-border p-5 space-y-3 text-xs text-gray-700 dark:text-app-text leading-relaxed">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-app-border pb-3">
              <h3 className="font-bold text-sm text-gray-900 dark:text-white">{uz ? 'Foydalanish qoidalari' : 'Условия использования'}</h3>
              <button
                onClick={() => setIsTermsOpen(false)}
                aria-label={uz ? 'Yopish' : 'Закрыть'}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-500"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {uz ? (
              <>
                <p>JanGO orqali buyurtma berish uchun Telegram botga telefon raqamingizni ulashasiz. Buyurtma narxi, yetkazish va chegirmalar server tomonidan hisoblanadi; ilovada ko'rsatilgan jami summa yakuniy hisoblanadi.</p>
                <p>Buyurtmani yuborgandan keyin 30 soniya ichida (oshxona qabul qilmaguncha) bekor qilishingiz mumkin; keyin bekor qilish uchun oshxonaga qo'ng'iroq qiling.{loyalty && ' J-Coins faqat JanGO ichida ishlatiladi, naqd pulga almashtirilmaydi; keshbek buyurtma yetkazilgach beriladi.'}</p>
                <h4 className="font-bold text-sm text-gray-900 dark:text-white pt-2">Maxfiylik siyosati</h4>
                <p>Biz faqat buyurtma uchun kerakli ma'lumotlarni saqlaymiz: ismingiz, telefon raqamingiz, yetkazish manzili va buyurtmalar tarixi. Ular faqat buyurtmani bajarish va siz bilan bog'lanish uchun ishlatiladi va uchinchi shaxslarga sotilmaydi.</p>
                <p>Ma'lumotlaringizni o'chirish yoki savollar uchun: {supportPhone}.</p>
              </>
            ) : (
              <>
                <p>Чтобы заказать в JanGO, вы делитесь номером телефона с Telegram-ботом. Цены, доставку и скидки рассчитывает сервер; итоговая сумма в приложении является окончательной.</p>
                <p>Заказ можно отменить в течение 30 секунд после отправки (пока кухня его не приняла); позже для отмены позвоните на кухню.{loyalty && ' J-Coins используются только в JanGO и не обмениваются на деньги; кэшбэк начисляется после доставки заказа.'}</p>
                <h4 className="font-bold text-sm text-gray-900 dark:text-white pt-2">Политика конфиденциальности</h4>
                <p>Мы храним только данные, нужные для заказа: имя, номер телефона, адрес доставки и историю заказов. Они используются только для выполнения заказа и связи с вами и не продаются третьим лицам.</p>
                <p>Удалить данные или задать вопрос: {supportPhone}.</p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
