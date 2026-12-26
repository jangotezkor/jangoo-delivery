import React, { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import {
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  ChevronRight,
  Ticket,
  CheckCircle2,
  Navigation,
  Building,
  CreditCard,
  Banknote,
  Sparkles,
  Zap,
  Truck,
  Utensils,
  ShieldCheck,
  Coins,
  Loader2
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useTelegram, APP_COLORS } from '../../hooks/useTelegram';
import { OrderSuccessModal } from '../OrderSuccessModal';
import { Branch, Order, PaymentMethod } from '../../types';
import { cashbackFor, formatSum, showAppAlert } from '../../utils/format';
import { BranchState, branchStateText, getBranchState } from '../../utils/branchHours';
import { serverNow } from '../../utils/serverTime';
import { useNow } from '../../hooks/useNow';

/** Why the order button cannot send an order right now (precedence: maintenance, closed, minimum). */
type Block = { kind: 'maintenance' } | { kind: 'closed'; state: BranchState } | { kind: 'min'; missing: number; min: number };

function blockFor(maintenance: boolean, branch: Branch, subtotal: number, minOrder: number, now: number): Block | null {
  if (maintenance) return { kind: 'maintenance' };
  const state = getBranchState(branch, now);
  if (!state.open) return { kind: 'closed', state };
  if (minOrder > 0 && subtotal < minOrder) return { kind: 'min', missing: minOrder - subtotal, min: minOrder };
  return null;
}

/** Short text for the order button. */
function blockLabel(b: Block, uz: boolean): string {
  if (b.kind === 'maintenance') return uz ? 'Texnik ishlar ketmoqda' : 'Технические работы';
  if (b.kind === 'closed') return branchStateText(b.state, uz ? 'uz' : 'ru');
  return uz ? `Yana ${formatSum(b.missing)} so'm qo'shing` : `Добавьте ещё на ${formatSum(b.missing)} сум`;
}

const PAYMENT_OPTIONS: { id: PaymentMethod; nameUz: string; nameRu: string; hintUz: string; hintRu: string }[] = [
  { id: 'cash', nameUz: 'Naqd pul', nameRu: 'Наличные', hintUz: '', hintRu: '' },
  { id: 'click', nameUz: 'Click', nameRu: 'Click', hintUz: "Click ilovasi orqali to'lov", hintRu: 'Оплата через приложение Click' },
  { id: 'payme', nameUz: 'Payme', nameRu: 'Payme', hintUz: "Payme ilovasi orqali to'lov", hintRu: 'Оплата через приложение Payme' },
  { id: 'card', nameUz: 'Karta (Uzcard/Humo)', nameRu: 'Карта (Uzcard/Humo)', hintUz: 'Uzcard / Humo, SMS tasdiqlash bilan', hintRu: 'Uzcard / Humo с SMS-подтверждением' },
  { id: 'gpay', nameUz: 'Google Pay', nameRu: 'Google Pay', hintUz: 'Google Pay (test rejimi)', hintRu: 'Google Pay (тестовый режим)' },
];

export const CartTab: React.FC = () => {
  const {
    cart,
    updateQuantity,
    removeFromCart,
    clearCart,
    cartSubtotal,
    deliveryFee,
    discountAmount,
    cartTotal,
    appliedPromo,
    applyPromoCode,
    removePromoCode,
    deliveryType,
    setDeliveryType,
    selectedAddress,
    selectedBranch,
    setIsAddressModalOpen,
    createOrder,
    isPlacingOrder,
    addToCart,
    setActiveTab,
    isUserAuthenticated,
    isAuthResolving,
    isAddressModalOpen,
    isPaymentModalOpen,
    isAuthModalOpen,
    activeProductModal,
    setIsAuthModalOpen,
    setIsPaymentModalOpen,
    setActiveOrderForPayment,
    appSettings,
    refreshShopState,
    user,
    products,
    lang
  } = useApp();

  const { tg, hapticImpact, hapticNotification } = useTelegram();
  // Inside Telegram the native MainButton is the checkout button; the in-page one is only for browsers.
  const usesMainButton = Boolean(tg?.MainButton && (tg as any).initData);
  const anyModalOpen = Boolean(isAddressModalOpen || isPaymentModalOpen || isAuthModalOpen || activeProductModal);
  const uz = lang === 'uz';
  const som = uz ? "so'm" : 'сум';

  const [promoInput, setPromoInput] = useState('');
  const [promoError, setPromoError] = useState<string | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<PaymentMethod>('cash');
  const [orderComment, setOrderComment] = useState('');
  const [lastCreatedOrder, setLastCreatedOrder] = useState<Order | null>(null);

  const [useCoins, setUseCoins] = useState<boolean>(false);
  const [cutleryNeeded, setCutleryNeeded] = useState<boolean>(true);
  const [leaveAtDoor, setLeaveAtDoor] = useState<boolean>(false);

  const isPickup = deliveryType === 'pickup';

  // Re-render every 30 s so a branch that opens or closes changes the button without a tap
  useNow(30_000);
  const block = blockFor(Boolean(appSettings.maintenanceMode), selectedBranch, cartSubtotal, Number(appSettings.minOrderAmount) || 0, serverNow());
  const blockText = block ? blockLabel(block, uz) : null;
  const branchState = getBranchState(selectedBranch, serverNow());

  // The shop state is read fresh when the cart opens, when the app comes back and once a minute
  const refreshRef = useRef(refreshShopState);
  refreshRef.current = refreshShopState;
  useEffect(() => {
    void refreshRef.current();
    const timer = setInterval(() => void refreshRef.current(), 60_000);
    const onVisible = () => {
      if (!document.hidden) void refreshRef.current();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Only payment methods the server reports as configured (cash always works)
  const available = appSettings.availablePaymentMethods && appSettings.availablePaymentMethods.length > 0
    ? appSettings.availablePaymentMethods
    : ['cash'];
  const paymentOptions = PAYMENT_OPTIONS.filter(p => available.includes(p.id));
  const availableKey = available.join(',');
  useEffect(() => {
    if (!availableKey.split(',').includes(selectedPayment)) setSelectedPayment('cash');
  }, [availableKey, selectedPayment]);

  const upsellProducts = products
    .filter(p => (p.categoryId === 'gazaklar' || p.categoryId === 'ichimliklar') && p.inStock !== false)
    .slice(0, 4);

  const freeThreshold = appSettings.freeDeliveryThreshold || 120000;
  const diffToFree = Math.max(0, freeThreshold - cartSubtotal);
  const freeProgress = Math.min(100, Math.round((cartSubtotal / freeThreshold) * 100));

  // J-Coins: only for signed-in users; the server checks the real balance again (same limits).
  const canUseCoins = isUserAuthenticated && (user.coins || 0) > 0;
  const maxCoinsDiscount = canUseCoins ? Math.min(user.coins || 0, 10000, Math.floor(cartSubtotal * 0.3)) : 0;
  const coinsDiscount = useCoins ? maxCoinsDiscount : 0;

  const adjustedTotal = Math.max(0, cartTotal - coinsDiscount);
  const cashbackPercent = appSettings.cashbackPercent ?? 5;
  const expectedCashback = cashbackFor(cartSubtotal, discountAmount + coinsDiscount, cashbackPercent);

  const handleApplyPromo = (code = promoInput) => {
    if (!code.trim()) return;
    const result = applyPromoCode(code);
    if (result.ok) {
      setPromoError(null);
      setPromoInput('');
      hapticNotification('success');
    } else {
      setPromoError(
        result.reason === 'minimum'
          ? (uz ? `Minimal buyurtma summasi: ${formatSum(result.minOrderAmount)} so'm` : `Минимальная сумма заказа: ${formatSum(result.minOrderAmount)} сум`)
          : (uz ? "Bunday promokod yo'q yoki muddati tugagan" : 'Такого промокода нет или срок его действия истёк')
      );
      hapticNotification('error');
    }
  };

  const busyRef = useRef(false);

  const handleCheckout = useCallback(async () => {
    if (busyRef.current || isPlacingOrder) return; // double tap / second MainButton press
    hapticImpact('heavy');
    if (!isUserAuthenticated) {
      hapticNotification('warning');
      setIsAuthModalOpen(true);
      return;
    }
    if (!isPickup && !selectedAddress.trim()) {
      hapticNotification('warning');
      showAppAlert(uz ? 'Yetkazish manzilini tanlang' : 'Укажите адрес доставки');
      setIsAddressModalOpen(true);
      return;
    }
    busyRef.current = true;
    try { (tg?.MainButton as any)?.showProgress?.(false); (tg?.MainButton as any)?.disable?.(); } catch {}

    let fullComment = orderComment.trim();
    if (!isPickup && leaveAtDoor) fullComment += (fullComment ? ' | ' : '') + 'Eshik oldida qoldiring (aloqasiz)';
    if (!cutleryNeeded) fullComment += (fullComment ? ' | ' : '') + 'Asbob-anjomlar kerak emas';
    if (useCoins && coinsDiscount > 0) fullComment += (fullComment ? ' | ' : '') + `J-Coins ishlatildi: -${formatSum(coinsDiscount)} so'm`;

    try {
      // The button is only gray, never disabled: the server decides and explains a rejection
      const result = await createOrder(selectedPayment, fullComment, adjustedTotal, useCoins ? coinsDiscount : 0);
      if (!result.ok) {
        if (!result.busy && result.error) {
          hapticNotification('error');
          showAppAlert(result.error);
        }
        return;
      }
      setUseCoins(false);
      setOrderComment('');
      if (selectedPayment === 'cash') {
        setLastCreatedOrder(result.order);
      } else {
        setActiveOrderForPayment(result.order);
        setIsPaymentModalOpen(true);
      }
    } finally {
      busyRef.current = false;
      try { (tg?.MainButton as any)?.hideProgress?.(); (tg?.MainButton as any)?.enable?.(); } catch {}
    }
  }, [
    isPlacingOrder, hapticImpact, hapticNotification, isUserAuthenticated, setIsAuthModalOpen, isPickup, selectedAddress, uz,
    setIsAddressModalOpen, tg, orderComment, leaveAtDoor, cutleryNeeded,
    useCoins, coinsDiscount, createOrder, selectedPayment, adjustedTotal, setActiveOrderForPayment, setIsPaymentModalOpen
  ]);

  // Synchronize Telegram native MainButton
  const checkoutRef = useRef(handleCheckout);
  checkoutRef.current = handleCheckout;
  const onMain = useCallback(() => checkoutRef.current(), []);
  const showMainButton = cart.length > 0 && !lastCreatedOrder && !anyModalOpen;

  // Keep the label/price in step without re-creating the button
  useEffect(() => {
    if (!tg?.MainButton || !usesMainButton || !showMainButton) return;
    try {
      tg.MainButton.setText(
        blockText
          ? blockText.toUpperCase()
          : uz
            ? `BUYURTMA BERISH — ${formatSum(adjustedTotal)} SO'M`
            : `ОФОРМИТЬ ЗАКАЗ — ${formatSum(adjustedTotal)} СУМ`,
      );
    } catch {}
  }, [tg, usesMainButton, showMainButton, adjustedTotal, uz, blockText]);

  useEffect(() => {
    if (!tg?.MainButton || !usesMainButton) return;
    if (!showMainButton) {
      try { tg.MainButton.hide(); } catch {}
      return;
    }
    try {
      (tg.MainButton as any).setParams?.({ color: APP_COLORS.primaryStrong, text_color: '#ffffff' });
      tg.MainButton.show();
      tg.MainButton.onClick(onMain);
    } catch {}
    return () => {
      try {
        tg.MainButton.offClick(onMain);
        tg.MainButton.hide();
      } catch {}
    };
  }, [tg, usesMainButton, showMainButton, onMain]);

  // A gray button while the order cannot be sent (it stays tappable)
  const blocked = block !== null;
  useEffect(() => {
    if (!tg?.MainButton || !usesMainButton || !showMainButton) return;
    try {
      (tg.MainButton as any).setParams?.(
        blocked ? { color: '#e5e7eb', text_color: '#374151' } : { color: APP_COLORS.primaryStrong, text_color: '#ffffff' },
      );
    } catch {}
  }, [tg, usesMainButton, showMainButton, blocked]);

  // Publish the in-page checkout bar height so the page padding can clear it
  const checkoutBarRef = useRef<HTMLDivElement>(null);
  const checkoutBarVisible = cart.length > 0 && !usesMainButton && !anyModalOpen;
  useLayoutEffect(() => {
    const root = document.documentElement;
    const el = checkoutBarRef.current;
    if (!checkoutBarVisible || !el) return;
    const update = () => root.style.setProperty('--cart-bar-h', `${el.offsetHeight + 8}px`);
    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.style.setProperty('--cart-bar-h', '0px');
    };
  }, [checkoutBarVisible]);

  if (cart.length === 0) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center p-6 text-center bg-gray-50 dark:bg-app-bg text-gray-900 dark:text-app-text transition-colors">
        <div className="w-24 h-24 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-400 flex items-center justify-center mb-4">
          <ShoppingBag className="w-12 h-12" />
        </div>
        <h3 className="text-xl font-black text-gray-900 dark:text-white leading-snug">
          {uz ? "Savatingiz bo'sh" : 'Ваша корзина пуста'}
        </h3>
        <p className="text-xs text-gray-500 dark:text-app-muted mt-1 max-w-xs leading-relaxed">
          {uz
            ? 'Menyudan xohlagan taomlaringizni tanlab, buyurtma bering!'
            : 'Выберите вкусные блюда из меню и оформите заказ!'}
        </p>
        <button
          onClick={() => setActiveTab('menu')}
          className="mt-6 px-6 py-3 rounded-2xl bg-brand-600 hover:bg-brand-700 active:scale-95 transition-all text-white font-extrabold text-xs shadow-md shadow-brand-700/20"
        >
          {uz ? "Menyuga o'tish" : 'В меню'}
        </button>

        {lastCreatedOrder && (
          <OrderSuccessModal
            order={lastCreatedOrder}
            onClose={() => setLastCreatedOrder(null)}
          />
        )}
      </div>
    );
  }

  return (
    <div style={{ paddingBottom: 'calc(var(--bottom-nav-h, calc(5.5rem + env(safe-area-inset-bottom))) + var(--cart-bar-h, 0px) + 1rem)' }} className="p-4 space-y-4 bg-gray-50 dark:bg-app-bg text-gray-900 dark:text-app-text min-h-screen transition-colors">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-black text-gray-900 dark:text-white">
          {uz ? 'Savat' : 'Корзина'}
        </h2>
        <button
          onClick={clearCart}
          disabled={isPlacingOrder}
          className="text-xs font-semibold text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 flex items-center space-x-1 disabled:opacity-40"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>{uz ? 'Tozalash' : 'Очистить'}</span>
        </button>
      </div>

      {user.isBlocked && (
        <div role="alert" className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-800 dark:text-red-300">
          {uz
            ? `Sizning raqamingizdan buyurtma qabul qilinmaydi. Savol bo'lsa, qo'ng'iroq qiling: ${appSettings.supportPhone || appSettings.phone}`
            : `Заказы с вашего номера не принимаются. Если есть вопросы, позвоните: ${appSettings.supportPhone || appSettings.phone}`}
        </div>
      )}

      {/* Free delivery progress (delivery only) */}
      {!isPickup && (
        <div className="p-3.5 rounded-2xl bg-white dark:bg-app-surface border border-gray-100 dark:border-app-border shadow-xs space-y-2 transition-colors">
          <div className="flex items-center justify-between text-xs font-bold">
            <div className="flex items-center space-x-2">
              <Truck className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0" />
              <span className="text-gray-800 dark:text-app-text">
                {diffToFree === 0 ? (
                  <span className="text-brand-700 dark:text-brand-400 font-black">
                    {uz ? '🎉 Yetkazib berish siz uchun BEPUL!' : '🎉 Доставка для вас БЕСПЛАТНО!'}
                  </span>
                ) : uz ? (
                  <span>
                    Bepul yetkazishgacha yana <span className="text-brand-700 dark:text-brand-400 font-black">{formatSum(diffToFree)} so'm</span>
                  </span>
                ) : (
                  <span>
                    Добавьте ещё <span className="text-brand-700 dark:text-brand-400 font-black">{formatSum(diffToFree)} сум</span> для бесплатной доставки
                  </span>
                )}
              </span>
            </div>
            <span className="text-brand-700 dark:text-brand-400 font-bold text-xs shrink-0">
              {freeProgress}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-gray-100 dark:bg-app-raised overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-brand-500 via-teal-500 to-green-500 rounded-full transition-all duration-500"
              style={{ width: `${freeProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Sign-in banner */}
      {!isUserAuthenticated && !isAuthResolving && (
        <div
          onClick={() => setIsAuthModalOpen(true)}
          className="p-3 bg-gradient-to-r from-brand-600 to-green-700 text-white rounded-2xl flex items-center justify-between cursor-pointer shadow-sm hover:opacity-95 transition-all"
        >
          <div className="flex items-center space-x-2">
            <span className="text-base">🎁</span>
            <div>
              <p className="text-xs font-bold">{uz ? "Kiring va +10 000 J-Coins sovg'a oling" : 'Войдите и получите +10 000 J-Coins'}</p>
              <p className="text-xs text-brand-100">{uz ? 'Buyurtma berish uchun telefon raqam kerak' : 'Для заказа нужен номер телефона'}</p>
            </div>
          </div>
          <span className="text-xs font-bold bg-white/20 px-2.5 py-1 rounded-xl shrink-0">{uz ? 'Kirish →' : 'Войти →'}</span>
        </div>
      )}

      {/* Cart items */}
      <div className="space-y-2.5">
        {cart.map((item) => (
          <div
            key={item.cartItemId}
            className="p-3 bg-white dark:bg-app-surface rounded-2xl border border-gray-100 dark:border-app-border shadow-xs flex items-center justify-between transition-colors"
          >
            <div className="flex items-center space-x-3 min-w-0 flex-1">
              <img
                src={item.product.image}
                alt={item.product.titleUz}
                className="w-16 h-16 rounded-xl object-cover shrink-0 bg-gray-50 dark:bg-app-raised"
              />
              <div className="min-w-0">
                <h4 className="font-extrabold text-sm text-gray-900 dark:text-white leading-snug truncate">
                  {uz ? item.product.titleUz : item.product.titleRu}
                </h4>

                <div className="text-xs text-gray-500 dark:text-app-muted space-y-0.5 mt-0.5">
                  {item.selectedSize && (
                    <span className="text-brand-700 dark:text-brand-400 font-semibold block">
                      {uz ? item.selectedSize.nameUz : item.selectedSize.nameRu}
                    </span>
                  )}
                  {item.selectedAddons.length > 0 && (
                    <span className="truncate block text-gray-400 dark:text-gray-400">
                      +{item.selectedAddons.map(a => uz ? a.nameUz : a.nameRu).join(', ')}
                    </span>
                  )}
                  {item.remarks && (
                    <span className="block italic text-amber-700 dark:text-amber-400 truncate">
                      📝 {item.remarks}
                    </span>
                  )}
                </div>

                <div className="font-bold text-xs text-gray-900 dark:text-white mt-1 whitespace-nowrap">
                  {formatSum(item.totalItemPrice)} {som}
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2 shrink-0 ml-2">
              <div className="flex items-center space-x-1.5 bg-gray-100 dark:bg-app-raised rounded-xl p-1">
                <button
                  onClick={() => updateQuantity(item.cartItemId, -1)}
                  disabled={isPlacingOrder}
                  aria-label={uz ? 'Kamaytirish' : 'Меньше'}
                  className="w-6 h-6 rounded-lg bg-white dark:bg-app-hover text-gray-700 dark:text-app-text shadow-2xs flex items-center justify-center active:scale-90 disabled:opacity-40"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="text-xs font-bold w-4 text-center text-gray-800 dark:text-white">
                  {item.quantity}
                </span>
                <button
                  onClick={() => updateQuantity(item.cartItemId, 1)}
                  disabled={isPlacingOrder}
                  aria-label={uz ? "Ko'paytirish" : 'Больше'}
                  className="w-6 h-6 rounded-lg bg-brand-600 text-white shadow-2xs flex items-center justify-center active:scale-90 disabled:opacity-40"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <button
                onClick={() => removeFromCart(item.cartItemId)}
                disabled={isPlacingOrder}
                aria-label={uz ? "O'chirish" : 'Удалить'}
                className="w-7 h-7 rounded-xl text-gray-300 dark:text-gray-500 hover:text-red-500 dark:hover:text-red-400 flex items-center justify-center transition-colors disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Upsell snacks & drinks */}
      {upsellProducts.length > 0 && (
        <div className="pt-2">
          <label className="block text-xs font-bold text-gray-700 dark:text-app-muted uppercase tracking-wider mb-2">
            {uz ? "Gazak yoki ichimlik qo'shasizmi?" : 'Добавить закуску или напиток?'}
          </label>
          <div className="flex space-x-2.5 overflow-x-auto no-scrollbar pb-1">
            {upsellProducts.map((p) => (
              <div
                key={p.id}
                className="w-36 shrink-0 bg-white dark:bg-app-surface p-2.5 rounded-2xl border border-gray-100 dark:border-app-border shadow-xs flex flex-col justify-between transition-colors"
              >
                <div className="w-full h-20 rounded-xl overflow-hidden bg-gray-50 dark:bg-app-raised mb-2">
                  <img src={p.image} alt={p.titleUz} className="w-full h-full object-cover" />
                </div>
                <h5 className="font-bold text-xs text-gray-900 dark:text-white truncate">
                  {uz ? p.titleUz : p.titleRu}
                </h5>
                <div className="mt-2 flex items-center justify-between gap-1">
                  <span className="min-w-0 truncate text-xs font-bold text-brand-700 dark:text-brand-400">
                    {formatSum(p.price)} {som}
                  </span>
                  <button
                    onClick={() => addToCart(p)}
                    aria-label={uz ? "Qo'shish" : 'Добавить'}
                    className="shrink-0 w-7 h-7 rounded-lg bg-brand-600 text-white flex items-center justify-center active:scale-90"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Promo code */}
      <div className="bg-white dark:bg-app-surface p-3.5 rounded-2xl border border-gray-100 dark:border-app-border shadow-xs space-y-2 transition-colors">
        <div className="flex items-center space-x-2 text-xs font-bold text-gray-800 dark:text-white">
          <Ticket className="w-4 h-4 text-brand-700 dark:text-brand-400" />
          <span>{uz ? 'Promokod' : 'Промокод'}</span>
        </div>

        {appliedPromo ? (
          <div className="flex items-center justify-between p-2.5 bg-brand-50 dark:bg-brand-950/50 rounded-xl border border-brand-200 dark:border-brand-800">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-brand-700 dark:text-brand-400" />
              <div>
                <span className="text-xs font-bold text-brand-800 dark:text-brand-300">{appliedPromo.code}</span>
                <span className="text-xs text-brand-700 dark:text-brand-400 ml-1.5 font-bold">
                  ({appliedPromo.discountPercent ? `-${appliedPromo.discountPercent}%` : `-${formatSum(appliedPromo.discountFixed || 0)} ${som}`})
                </span>
              </div>
            </div>
            <button
              onClick={removePromoCode}
              className="text-xs font-bold text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
            >
              {uz ? "O'chirish" : 'Удалить'}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex space-x-2">
              <input
                type="text"
                value={promoInput}
                onChange={(e) => { setPromoInput(e.target.value.toUpperCase()); setPromoError(null); }}
                placeholder={uz ? 'PROMOKOD' : 'ПРОМОКОД'}
                className="flex-1 min-w-0 px-3 py-2 bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border text-gray-900 dark:text-white rounded-xl text-xs font-bold uppercase focus:outline-hidden focus:border-brand-500"
              />
              <button
                onClick={() => handleApplyPromo()}
                className="px-4 py-2 bg-brand-600 hover:bg-brand-700 active:scale-95 transition-all text-white font-bold text-xs rounded-xl shrink-0"
              >
                {uz ? "Qo'llash" : 'Применить'}
              </button>
            </div>
          </div>
        )}
        {promoError && !appliedPromo && (
          <p className="text-xs font-semibold text-red-500 dark:text-red-400">{promoError}</p>
        )}
      </div>

      {/* Delivery / pickup */}
      <div className="bg-white dark:bg-app-surface p-3.5 rounded-2xl border border-gray-100 dark:border-app-border shadow-xs space-y-3 transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-gray-700 dark:text-app-muted uppercase tracking-wider">
            {uz ? 'Qabul qilish usuli' : 'Способ получения'}
          </span>
          <button
            onClick={() => setIsAddressModalOpen(true)}
            className="text-xs font-bold text-brand-700 dark:text-brand-400 flex items-center space-x-0.5"
          >
            <span>{uz ? "O'zgartirish" : 'Изменить'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-1 bg-gray-100 dark:bg-app-raised rounded-xl flex">
          <button
            onClick={() => setDeliveryType('delivery')}
            className={`flex-1 py-2 rounded-lg font-bold text-xs transition-all flex items-center justify-center space-x-1.5 ${
              !isPickup
                ? 'bg-white dark:bg-app-hover text-brand-700 dark:text-brand-400 shadow-xs'
                : 'text-gray-500 dark:text-app-muted'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>{uz ? 'Yetkazish' : 'Доставка'}</span>
          </button>
          <button
            onClick={() => setDeliveryType('pickup')}
            className={`flex-1 py-2 rounded-lg font-bold text-xs transition-all flex items-center justify-center space-x-1.5 ${
              isPickup
                ? 'bg-white dark:bg-app-hover text-brand-700 dark:text-brand-400 shadow-xs'
                : 'text-gray-500 dark:text-app-muted'
            }`}
          >
            <Building className="w-3.5 h-3.5" />
            <span>{uz ? 'Olib ketish' : 'Самовывоз'}</span>
          </button>
        </div>

        <div
          onClick={() => setIsAddressModalOpen(true)}
          className="text-xs text-gray-800 dark:text-app-text bg-gray-50 dark:bg-app-raised/80 p-2.5 rounded-xl border border-gray-100 dark:border-app-border cursor-pointer"
        >
          <p className={`font-extrabold ${!isPickup && !selectedAddress ? 'text-red-500' : 'text-gray-900 dark:text-white'}`}>
            {isPickup
              ? (uz ? selectedBranch.nameUz : selectedBranch.nameRu)
              : selectedAddress || (uz ? 'Manzilni tanlang' : 'Выберите адрес')}
          </p>
          <p className="text-xs text-brand-700 dark:text-brand-400 font-semibold mt-0.5">
            {!isPickup
              ? `⏱ ${uz ? appSettings.deliveryNoticeUz : appSettings.deliveryNoticeRu}`
              : `⏱ ${selectedBranch.workHours}`}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-xs min-w-0">
            {!isPickup && (
              <span className="font-bold text-gray-900 dark:text-white">{uz ? selectedBranch.nameUz : selectedBranch.nameRu || selectedBranch.nameUz} · </span>
            )}
            <span className={branchState.open ? 'font-semibold text-brand-700 dark:text-brand-400' : 'font-semibold text-red-600 dark:text-red-400'}>
              {branchStateText(branchState, uz ? 'uz' : 'ru')}
            </span>
          </p>
          <button
            onClick={e => {
              e.stopPropagation();
              setActiveTab('kitchens');
            }}
            className="shrink-0 min-h-[44px] px-3 text-xs font-bold text-brand-700 dark:text-brand-400"
          >
            {uz ? 'Boshqa oshxonani tanlash' : 'Выбрать другую кухню'}
          </button>
        </div>
      </div>

      {/* Payment method: only configured ones */}
      <div className="bg-white dark:bg-app-surface p-3.5 rounded-2xl border border-gray-100 dark:border-app-border shadow-xs space-y-2.5">
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
          {uz ? "To'lov turi" : 'Способ оплаты'}
        </label>

        <div className="grid grid-cols-2 gap-2">
          {paymentOptions.map((item) => {
            const isSelected = selectedPayment === item.id;
            const Icon = item.id === 'cash' ? Banknote : item.id === 'gpay' ? Zap : CreditCard;
            return (
              <button
                key={item.id}
                onClick={() => setSelectedPayment(item.id)}
                className={`p-2.5 rounded-xl border text-left flex items-center space-x-2.5 transition-all ${
                  isSelected
                    ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/40 font-bold text-brand-950 dark:text-brand-300 shadow-xs ring-1 ring-brand-400'
                    : 'border-gray-200 dark:border-app-border bg-gray-50 dark:bg-app-raised text-gray-700 dark:text-gray-300 font-medium'
                }`}
              >
                <Icon className="w-4 h-4 text-brand-700 dark:text-brand-400" />
                <span className="text-xs">{uz ? item.nameUz : item.nameRu}</span>
              </button>
            );
          })}
        </div>

        <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-app-raised/80 border border-gray-100 dark:border-app-border text-xs font-semibold text-gray-800 dark:text-app-text">
          {selectedPayment === 'cash'
            ? (isPickup
              ? (uz ? '💵 Naqd pul: restoranda' : '💵 Наличные: в ресторане')
              : (uz ? '💵 Naqd pul: kuryer taomni topshirganda' : '💵 Наличные: курьеру при получении'))
            : (uz ? paymentOptions.find(p => p.id === selectedPayment)?.hintUz : paymentOptions.find(p => p.id === selectedPayment)?.hintRu)}
          {paymentOptions.length === 1 && (
            <span className="block mt-1 text-gray-500 dark:text-app-muted font-medium">
              {uz ? "Onlayn to'lov tez orada qo'shiladi." : 'Онлайн-оплата скоро появится.'}
            </span>
          )}
        </div>
      </div>

      {/* J-Coins (signed-in users only) */}
      {canUseCoins && maxCoinsDiscount > 0 && (
        <div className="bg-white dark:bg-app-surface p-3.5 rounded-2xl border border-amber-200 dark:border-amber-900/40 shadow-xs space-y-2.5 transition-colors">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center font-bold">
                <Coins className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-gray-900 dark:text-white flex items-center space-x-1.5">
                  <span>{uz ? 'J-Coins chegirmasi' : 'Скидка J-Coins'}</span>
                  <span className="px-1.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-xs font-extrabold">
                    🪙 {formatSum(user.coins)}
                  </span>
                </div>
                <div className="text-xs text-gray-500 dark:text-app-muted">
                  {uz
                    ? `${formatSum(maxCoinsDiscount)} so'mgacha (30%)`
                    : `В этом заказе до ${formatSum(maxCoinsDiscount)} сум (30% стоимости блюд)`}
                </div>
              </div>
            </div>
            {useCoins && (
              <span className="text-xs font-bold text-brand-700 dark:text-brand-400">
                -{formatSum(coinsDiscount)} {som}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setUseCoins(!useCoins)}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
              useCoins ? 'bg-brand-600 text-white shadow-xs' : 'bg-amber-500 hover:bg-amber-600 text-white shadow-xs'
            }`}
          >
            {useCoins
              ? (uz ? "✓ Qo'llandi (bekor qilish)" : '✓ Применено (отменить)')
              : (uz ? `🪙 ${formatSum(maxCoinsDiscount)} J-Coins ishlatish` : `🪙 Списать ${formatSum(maxCoinsDiscount)} J-Coins`)}
          </button>
        </div>
      )}

      {/* Preferences */}
      <div className="bg-white dark:bg-app-surface p-3.5 rounded-2xl border border-gray-100 dark:border-app-border shadow-xs space-y-3 transition-colors">
        <label className="flex items-center justify-between cursor-pointer">
          <div className="flex items-center space-x-2">
            <Utensils className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0" />
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">{uz ? 'Vilka-qoshiq va salfetka' : 'Приборы и салфетки'}</p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={cutleryNeeded}
            onChange={e => setCutleryNeeded(e.target.checked)}
            className="w-4 h-4 accent-brand-600 rounded cursor-pointer"
          />
        </label>

        {!isPickup && (
          <label className="flex items-center justify-between pt-2.5 border-t border-gray-100 dark:border-app-border cursor-pointer">
            <div className="flex items-center space-x-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div>
                <p className="text-xs font-bold text-gray-900 dark:text-white">{uz ? 'Eshik oldida qoldirish' : 'Оставить у двери'}</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={leaveAtDoor}
              onChange={e => setLeaveAtDoor(e.target.checked)}
              className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
            />
          </label>
        )}
      </div>

      {/* Order note */}
      <div className="bg-white dark:bg-app-surface p-3.5 rounded-2xl border border-gray-100 dark:border-app-border shadow-xs">
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5">
          {uz ? 'Kuryer yoki oshxonaga izoh' : 'Комментарий к заказу'}
        </label>
        <input
          type="text"
          value={orderComment}
          maxLength={300}
          onChange={(e) => setOrderComment(e.target.value)}
          placeholder={uz ? "Podyezd, mo'ljal, qo'ng'iroq qilmang..." : 'Подъезд, ориентир, не звонить...'}
          className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border text-xs text-gray-800 dark:text-white focus:outline-hidden focus:border-brand-500"
        />
      </div>

      {/* Price summary */}
      <div className="bg-white dark:bg-app-surface p-4 rounded-2xl border border-gray-100 dark:border-app-border shadow-xs space-y-2 text-xs">
        <div className="flex items-center justify-between text-gray-600 dark:text-app-muted">
          <span>{uz ? 'Taomlar:' : 'Блюда:'}</span>
          <span className="font-bold text-gray-900 dark:text-white">{formatSum(cartSubtotal)} {som}</span>
        </div>

        {!isPickup && (
          <div className="flex items-center justify-between text-gray-600 dark:text-app-muted">
            <span>{uz ? 'Yetkazib berish:' : 'Доставка:'}</span>
            <span className={`font-bold ${deliveryFee === 0 ? 'text-brand-700 dark:text-brand-400' : 'text-gray-900 dark:text-white'}`}>
              {deliveryFee === 0 ? (uz ? 'BEPUL' : 'БЕСПЛАТНО') : `${formatSum(deliveryFee)} ${som}`}
            </span>
          </div>
        )}

        {block?.kind === 'min' && (
          <div className="flex items-center justify-between text-red-600 dark:text-red-400 font-bold">
            <span>{uz ? `Minimal buyurtma: ${formatSum(block.min)} ${som}` : `Минимальный заказ: ${formatSum(block.min)} ${som}`}</span>
            <span>{uz ? `Yana ${formatSum(block.missing)} ${som}` : `Ещё ${formatSum(block.missing)} ${som}`}</span>
          </div>
        )}

        {discountAmount > 0 && (
          <div className="flex items-center justify-between text-brand-700 dark:text-brand-400 font-bold">
            <span>{uz ? 'Promokod chegirmasi:' : 'Скидка по промокоду:'}</span>
            <span>-{formatSum(discountAmount)} {som}</span>
          </div>
        )}

        {coinsDiscount > 0 && (
          <div className="flex items-center justify-between text-amber-600 font-bold">
            <span>{uz ? 'J-Coins chegirmasi:' : 'Скидка J-Coins:'}</span>
            <span>-{formatSum(coinsDiscount)} {som}</span>
          </div>
        )}

        <div className="pt-2 border-t border-gray-100 dark:border-app-border flex items-center justify-between text-sm font-bold text-gray-900 dark:text-white">
          <span>{uz ? "Jami to'lov:" : 'Итого к оплате:'}</span>
          <span className="text-brand-700 dark:text-brand-400 text-base">{formatSum(adjustedTotal)} {som}</span>
        </div>

        {isUserAuthenticated && expectedCashback > 0 && (
          <div className="pt-1 flex items-center space-x-1.5 text-xs text-amber-600 dark:text-amber-400 font-semibold">
            <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
            <span>
              {uz
                ? `+${formatSum(expectedCashback)} J-Coins keshbek (${cashbackPercent}%)`
                : `+${formatSum(expectedCashback)} J-Coins кэшбэк (${cashbackPercent}%) после доставки`}
            </span>
          </div>
        )}
      </div>

      {/* Browser checkout button (inside Telegram the native MainButton is used) */}
      {!usesMainButton && !anyModalOpen && (
        <div ref={checkoutBarRef} style={{ bottom: 'calc(var(--bottom-nav-h, calc(5.5rem + env(safe-area-inset-bottom))) + 0.5rem)' }} className="fixed left-0 right-0 z-30 px-4 max-w-lg mx-auto bg-white/95 dark:bg-app-surface/95 backdrop-blur-md py-2.5 border-t border-gray-100 dark:border-app-border transition-colors">
          <button
            onClick={handleCheckout}
            disabled={isPlacingOrder}
            aria-busy={isPlacingOrder}
            className={`w-full min-h-[44px] py-3.5 rounded-2xl active:scale-98 transition-all font-extrabold text-sm min-[360px]:text-base flex items-center justify-between gap-2 px-4 min-[360px]:px-5 disabled:opacity-70 disabled:cursor-wait ${
              blockText
                ? 'bg-gray-200 dark:bg-app-raised text-gray-800 dark:text-app-text'
                : 'bg-brand-700 hover:bg-brand-800 text-white shadow-xl shadow-brand-700/30'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0 text-left">
              {isPlacingOrder && <Loader2 className="w-4 h-4 animate-spin" />}
              {isPlacingOrder ? (uz ? 'Yuborilmoqda...' : 'Отправляем...') : (blockText ?? (uz ? 'Buyurtma berish' : 'Оформить заказ'))}
            </span>
            {!blockText && <span className="whitespace-nowrap shrink-0">{formatSum(adjustedTotal)} {som} →</span>}
          </button>
        </div>
      )}

      {lastCreatedOrder && (
        <OrderSuccessModal
          order={lastCreatedOrder}
          onClose={() => setLastCreatedOrder(null)}
        />
      )}
    </div>
  );
};
