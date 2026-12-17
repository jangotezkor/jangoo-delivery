import React, { useState, useEffect, useCallback } from 'react';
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
  Heart,
  Utensils,
  ShieldCheck,
  Coins
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useTelegram, APP_COLORS } from '../../hooks/useTelegram';
import { OrderSuccessModal } from '../OrderSuccessModal';
import { Order, PaymentMethod } from '../../types';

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
    promoCodes,
    deliveryType,
    setDeliveryType,
    selectedAddress,
    selectedBranch,
    setIsAddressModalOpen,
    createOrder,
    addToCart,
    setActiveTab,
    isUserAuthenticated,
    setIsAuthModalOpen,
    setIsPaymentModalOpen,
    setActiveOrderForPayment,
    appSettings,
    user,
    products,
    lang 
  } = useApp();

  const { tg, hapticImpact, hapticNotification } = useTelegram();
  // Inside Telegram the native MainButton is the checkout button; the in-page one is only for browsers.
  const usesMainButton = Boolean(tg?.MainButton && (tg as any).initData);

  const [promoInput, setPromoInput] = useState('');
  const [promoError, setPromoError] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<PaymentMethod>('cash');
  const [orderComment, setOrderComment] = useState('');
  const [lastCreatedOrder, setLastCreatedOrder] = useState<Order | null>(null);

  // Uzum Tezkor & Yandex Eats Features
  const [courierTip, setCourierTip] = useState<number>(0);
  const [useCoins, setUseCoins] = useState<boolean>(false);
  const [cutleryNeeded, setCutleryNeeded] = useState<boolean>(true);
  const [leaveAtDoor, setLeaveAtDoor] = useState<boolean>(false);

  // Dynamic recommendations to upsell from active catalog in D1
  const upsellProducts = products
    .filter(p => (p.categoryId === 'gazaklar' || p.categoryId === 'ichimliklar') && p.inStock !== false)
    .slice(0, 4);

  // Free delivery calculations
  const freeThreshold = appSettings.freeDeliveryThreshold || 120000;
  const diffToFree = Math.max(0, freeThreshold - cartSubtotal);
  const freeProgress = Math.min(100, Math.round((cartSubtotal / freeThreshold) * 100));

  // J-Coins discount calculation
  const maxCoinsDiscount = Math.min(user.coins || 0, 10000, Math.floor(cartSubtotal * 0.3));
  const coinsDiscount = useCoins ? maxCoinsDiscount : 0;

  // Final adjusted total
  const adjustedTotal = Math.max(0, cartTotal - coinsDiscount + courierTip);

  const handleApplyPromo = () => {
    if (!promoInput.trim()) return;
    const success = applyPromoCode(promoInput);
    if (success) {
      setPromoError(false);
      setPromoInput('');
      hapticNotification('success');
    } else {
      setPromoError(true);
      hapticNotification('error');
    }
  };

  const handleCheckout = useCallback(() => {
    hapticImpact('heavy');
    // Orders require a verified phone number (login code via the Telegram bot)
    if (!isUserAuthenticated) {
      hapticNotification('warning');
      setIsAuthModalOpen(true);
      return;
    }
    try { tg?.MainButton?.hide(); } catch {}
    
    // Build comprehensive note including courier instructions
    let fullComment = orderComment.trim();
    if (leaveAtDoor) fullComment += (fullComment ? ' | ' : '') + "Eshik oldida qoldiring (aloqasiz)";
    if (!cutleryNeeded) fullComment += (fullComment ? ' | ' : '') + "Asbob-anjomlar kerak emas (Eco)";
    if (courierTip > 0) fullComment += (fullComment ? ' | ' : '') + `Choypuli: ${courierTip.toLocaleString()} so'm`;
    if (useCoins && coinsDiscount > 0) fullComment += (fullComment ? ' | ' : '') + `J-Coins ishlatildi: -${coinsDiscount.toLocaleString()} so'm`;

    const order = createOrder(
      selectedPayment, 
      fullComment, 
      adjustedTotal, 
      useCoins ? coinsDiscount : 0
    );

    if (selectedPayment === 'cash') {
      setLastCreatedOrder(order);
    } else {
      setActiveOrderForPayment({
        ...order,
        total: adjustedTotal
      });
      setIsPaymentModalOpen(true);
    }
    // No tg.sendData here: it closes the Mini App, and the server already notifies the customer via the bot.
  }, [
    hapticImpact,
    tg,
    orderComment,
    leaveAtDoor,
    cutleryNeeded,
    courierTip,
    useCoins,
    coinsDiscount,
    createOrder,
    selectedPayment,
    adjustedTotal,
    setActiveOrderForPayment,
    setIsPaymentModalOpen,
    isUserAuthenticated,
    setIsAuthModalOpen,
    hapticNotification
  ]);

  // Synchronize Telegram native MainButton
  useEffect(() => {
    if (!tg?.MainButton || !usesMainButton) return;

    if (cart.length === 0 || lastCreatedOrder) {
      try { tg.MainButton.hide(); } catch {}
      return;
    }

    try {
      const buttonText = lang === 'uz'
        ? `BUYURTMA BERISH — ${adjustedTotal.toLocaleString()} SO'M`
        : `ОФОРМИТЬ ЗАКАЗ — ${adjustedTotal.toLocaleString()} СУМ`;

      tg.MainButton.setText(buttonText);
      (tg.MainButton as any).setParams?.({ color: APP_COLORS.primaryStrong, text_color: '#ffffff' });
      tg.MainButton.show();
      tg.MainButton.onClick(handleCheckout);

      return () => {
        try {
          tg.MainButton.offClick(handleCheckout);
          tg.MainButton.hide();
        } catch {}
      };
    } catch {}
  }, [tg, usesMainButton, cart.length, adjustedTotal, lang, lastCreatedOrder, handleCheckout]);

  if (cart.length === 0) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center p-6 text-center bg-gray-50 dark:bg-app-bg text-gray-900 dark:text-app-text transition-colors">
        <div className="w-24 h-24 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-400 flex items-center justify-center mb-4">
          <ShoppingBag className="w-12 h-12" />
        </div>
        <h3 className="text-xl font-black text-gray-900 dark:text-white leading-snug">
          {lang === 'uz' ? 'Savatingiz bo\'sh' : 'Ваша корзина пуста'}
        </h3>
        <p className="text-xs text-gray-500 dark:text-app-muted mt-1 max-w-xs leading-relaxed">
          {lang === 'uz' 
            ? 'Menyudan xohlagan lazzatli taomlarni tanlab, buyurtma bering!' 
            : 'Выберите вкусные блюда из меню и оформите заказ!'}
        </p>
        <button
          onClick={() => setActiveTab('menu')}
          className="mt-6 px-6 py-3 rounded-2xl bg-brand-600 hover:bg-brand-700 active:scale-95 transition-all text-white font-extrabold text-xs shadow-md shadow-brand-700/20"
        >
          {lang === 'uz' ? 'Menyuga o\'tish' : 'В меню'}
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
    <div className="pb-36 p-4 space-y-4 bg-gray-50 dark:bg-app-bg text-gray-900 dark:text-app-text min-h-screen transition-colors">
      {/* Header with Clear button */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-black text-gray-900 dark:text-white">
          {lang === 'uz' ? 'Savat' : 'Корзина'}
        </h2>
        <button
          onClick={clearCart}
          className="text-xs font-semibold text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 flex items-center space-x-1"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>{lang === 'uz' ? 'Tozalash' : 'Очистить'}</span>
        </button>
      </div>

      {/* 1. Uzum Tezkor / Yandex Eats Free Delivery Progress Bar */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-app-surface border border-gray-100 dark:border-app-border shadow-xs space-y-2 transition-colors">
        <div className="flex items-center justify-between text-xs font-bold">
          <div className="flex items-center space-x-2">
            <Truck className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0" />
            <span className="text-gray-800 dark:text-app-text">
              {diffToFree === 0 ? (
                <span className="text-brand-700 dark:text-brand-400 font-black">
                  🎉 Tabriklaymiz! Siz uchun yetkazib berish BEPUL!
                </span>
              ) : (
                <span>
                  Yetkazish bepul bo'lishi uchun yana <span className="text-brand-700 dark:text-brand-400 font-black">{diffToFree.toLocaleString()} so'm</span> qo'shing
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

      {/* Optional Auth Bonus Banner */}
      {!isUserAuthenticated && (
        <div 
          onClick={() => setIsAuthModalOpen(true)}
          className="p-3 bg-gradient-to-r from-brand-600 to-green-700 text-white rounded-2xl flex items-center justify-between cursor-pointer shadow-sm hover:opacity-95 transition-all"
        >
          <div className="flex items-center space-x-2">
            <span className="text-base">🎁</span>
            <div>
              <p className="text-xs font-bold">Ro'yxatdan o'ting va +10 000 so'm oling</p>
              <p className="text-xs text-brand-100">Keshbek va chegirmalar avtomatik ulanadi</p>
            </div>
          </div>
          <span className="text-xs font-bold bg-white/20 px-2.5 py-1 rounded-xl">Kirish &rarr;</span>
        </div>
      )}

      {/* Cart Items List */}
      <div className="space-y-2.5">
        {cart.map((item) => (
          <div
            key={item.cartItemId}
            className="p-3 bg-white dark:bg-app-surface rounded-2xl border border-gray-100 dark:border-app-border shadow-xs flex items-center justify-between transition-colors"
          >
            {/* Image & Title */}
            <div className="flex items-center space-x-3 truncate">
              <img
                src={item.product.image}
                alt={item.product.titleUz}
                className="w-16 h-16 rounded-xl object-cover shrink-0 bg-gray-50 dark:bg-app-raised"
              />
              <div className="truncate">
                <h4 className="font-extrabold text-sm text-gray-900 dark:text-white leading-snug truncate">
                  {lang === 'uz' ? item.product.titleUz : item.product.titleRu}
                </h4>
                
                {/* Size & Addon tags */}
                <div className="text-xs text-gray-500 dark:text-app-muted space-y-0.5 mt-0.5">
                  {item.selectedSize && (
                    <span className="text-brand-700 dark:text-brand-400 font-semibold block">
                      {lang === 'uz' ? item.selectedSize.nameUz : item.selectedSize.nameRu}
                    </span>
                  )}
                  {item.selectedAddons.length > 0 && (
                    <span className="truncate block text-gray-400 dark:text-gray-400">
                      +{item.selectedAddons.map(a => lang === 'uz' ? a.nameUz : a.nameRu).join(', ')}
                    </span>
                  )}
                </div>

                <div className="font-bold text-xs text-gray-900 dark:text-white mt-1">
                  {item.totalItemPrice.toLocaleString()} {lang === 'uz' ? 'so\'m' : 'сум'}
                </div>
              </div>
            </div>

            {/* Stepper & Remove */}
            <div className="flex items-center space-x-2 shrink-0 ml-2">
              <div className="flex items-center space-x-1.5 bg-gray-100 dark:bg-app-raised rounded-xl p-1">
                <button
                  onClick={() => updateQuantity(item.cartItemId, -1)}
                  className="w-6 h-6 rounded-lg bg-white dark:bg-app-hover text-gray-700 dark:text-app-text shadow-2xs flex items-center justify-center active:scale-90"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="text-xs font-bold w-4 text-center text-gray-800 dark:text-white">
                  {item.quantity}
                </span>
                <button
                  onClick={() => updateQuantity(item.cartItemId, 1)}
                  className="w-6 h-6 rounded-lg bg-brand-600 text-white shadow-2xs flex items-center justify-center active:scale-90"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <button
                onClick={() => removeFromCart(item.cartItemId)}
                className="w-7 h-7 rounded-xl text-gray-300 dark:text-gray-500 hover:text-red-500 dark:hover:text-red-400 flex items-center justify-center transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Upsell Drinks & Snacks */}
      <div className="pt-2">
        <label className="block text-xs font-bold text-gray-700 dark:text-app-muted uppercase tracking-wider mb-2">
          {lang === 'uz' ? 'Sous yoki ichimlik qo\'shishni xohlaysizmi?' : 'Добавить соус или напиток?'}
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
                {lang === 'uz' ? p.titleUz : p.titleRu}
              </h5>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-xs font-bold text-brand-700 dark:text-brand-400">
                  {p.price.toLocaleString()} so'm
                </span>
                <button
                  onClick={() => addToCart(p)}
                  className="w-6 h-6 rounded-lg bg-brand-600 text-white flex items-center justify-center active:scale-90"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Promo Code Input */}
      <div className="bg-white dark:bg-app-surface p-3.5 rounded-2xl border border-gray-100 dark:border-app-border shadow-xs space-y-2 transition-colors">
        <div className="flex items-center space-x-2 text-xs font-bold text-gray-800 dark:text-white">
          <Ticket className="w-4 h-4 text-brand-700 dark:text-brand-400" />
          <span>{lang === 'uz' ? 'Promokod' : 'Промокод'}</span>
        </div>

        {appliedPromo ? (
          <div className="flex items-center justify-between p-2.5 bg-brand-50 dark:bg-brand-950/50 rounded-xl border border-brand-200 dark:border-brand-800">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-brand-700 dark:text-brand-400" />
              <div>
                <span className="text-xs font-bold text-brand-800 dark:text-brand-300">{appliedPromo.code}</span>
                <span className="text-xs text-brand-700 dark:text-brand-400 ml-1.5 font-bold">
                  ({appliedPromo.discountPercent ? `-${appliedPromo.discountPercent}%` : `-${(appliedPromo.discountFixed || 0).toLocaleString()} so'm`})
                </span>
              </div>
            </div>
            <button
              onClick={removePromoCode}
              className="text-xs font-bold text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
            >
              {lang === 'uz' ? 'O\'chirish' : 'Удалить'}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex space-x-2">
              <input
                type="text"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                placeholder="JANGOO10"
                className="flex-1 px-3 py-2 bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border text-gray-900 dark:text-white rounded-xl text-xs font-bold uppercase focus:outline-hidden focus:border-brand-500"
              />
              <button
                onClick={handleApplyPromo}
                className="px-4 py-2 bg-brand-600 hover:bg-brand-700 active:scale-95 transition-all text-white font-bold text-xs rounded-xl"
              >
                {lang === 'uz' ? 'Qo\'llash' : 'Применить'}
              </button>
            </div>

            {/* Quick Promo Chips */}
            {promoCodes && promoCodes.filter(p => p.isActive).length > 0 && (
              <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar pt-1">
                <span className="text-xs text-gray-400 dark:text-gray-400 shrink-0">Ommabop:</span>
                {promoCodes.filter(p => p.isActive).slice(0, 3).map(p => (
                  <button
                    key={p.id}
                    onClick={() => {
                      setPromoInput(p.code);
                      applyPromoCode(p.code);
                    }}
                    className="px-2 py-0.5 rounded-lg bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-400 border border-brand-200 dark:border-brand-800 text-xs font-bold shrink-0 hover:bg-brand-100 dark:hover:bg-brand-900/60"
                  >
                    🏷️ {p.code} ({p.discountType === 'percentage' ? `${p.discountValue}%` : `${p.discountValue.toLocaleString()} so'm`})
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {promoError && (
          <p className="text-xs font-semibold text-red-500 dark:text-red-400">
            {lang === 'uz' ? 'Noto\'g\'ri promokod yoki minimal summa yetarli emas' : 'Неверный промокод'}
          </p>
        )}
      </div>

      {/* Delivery / Pickup Address Confirmation */}
      <div className="bg-white dark:bg-app-surface p-3.5 rounded-2xl border border-gray-100 dark:border-app-border shadow-xs space-y-3 transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-gray-700 dark:text-app-muted uppercase tracking-wider">
            {lang === 'uz' ? 'Qabul qilish usuli' : 'Способ доставки'}
          </span>
          <button
            onClick={() => setIsAddressModalOpen(true)}
            className="text-xs font-bold text-brand-700 dark:text-brand-400 flex items-center space-x-0.5"
          >
            <span>{lang === 'uz' ? 'O\'zgartirish' : 'Изменить'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-1 bg-gray-100 dark:bg-app-raised rounded-xl flex">
          <button
            onClick={() => setDeliveryType('delivery')}
            className={`flex-1 py-2 rounded-lg font-bold text-xs transition-all flex items-center justify-center space-x-1.5 ${
              deliveryType === 'delivery'
                ? 'bg-white dark:bg-app-hover text-brand-700 dark:text-brand-400 shadow-xs'
                : 'text-gray-500 dark:text-app-muted'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>{lang === 'uz' ? 'Yetkazish' : 'Доставка'}</span>
          </button>
          <button
            onClick={() => setDeliveryType('pickup')}
            className={`flex-1 py-2 rounded-lg font-bold text-xs transition-all flex items-center justify-center space-x-1.5 ${
              deliveryType === 'pickup'
                ? 'bg-white dark:bg-app-hover text-brand-700 dark:text-brand-400 shadow-xs'
                : 'text-gray-500 dark:text-app-muted'
            }`}
          >
            <Building className="w-3.5 h-3.5" />
            <span>{lang === 'uz' ? 'Olib ketish' : 'Самовывоз'}</span>
          </button>
        </div>

        <div className="text-xs text-gray-800 dark:text-app-text bg-gray-50 dark:bg-app-raised/80 p-2.5 rounded-xl border border-gray-100 dark:border-app-border">
          <p className="font-extrabold text-gray-900 dark:text-white">
            {deliveryType === 'delivery' ? selectedAddress : selectedBranch.nameUz}
          </p>
          <p className="text-xs text-brand-700 dark:text-brand-400 font-semibold mt-0.5">
            {deliveryType === 'delivery' ? '⏱ 30 daqiqada yetkazamiz' : `⏱ ${selectedBranch.distance} • ${selectedBranch.workHours}`}
          </p>
        </div>
      </div>

      {/* Payment Method Selector */}
      {/* Payment System Selection */}
      <div className="bg-white dark:bg-app-surface p-3.5 rounded-2xl border border-gray-100 dark:border-app-border shadow-xs space-y-2.5">
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
          {lang === 'uz' ? 'To\'lov turi' : 'Способ оплаты'}
        </label>

        {/* Priority 1-Tap Google Pay / Apple Pay */}
        <div 
          onClick={() => setSelectedPayment('gpay')}
          className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${
            selectedPayment === 'gpay'
              ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200 ring-2 ring-amber-400 shadow-xs'
              : 'border-amber-200 dark:border-amber-800/40 bg-amber-50/30 dark:bg-app-raised/60 hover:bg-amber-50/50 text-gray-800 dark:text-gray-200'
          }`}
        >
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-400 text-white flex items-center justify-center font-black shadow-sm">
              <Zap className="w-5 h-5 fill-white" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-extrabold text-xs">Google Pay / Apple Pay</span>
                <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-white text-[9px] font-black uppercase tracking-wide">
                  1-bosishda to'lash
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-app-muted">
                Kartani kiritish shart emas, barmoq izi yoki Face ID bilan to'lang
              </p>
            </div>
          </div>
          <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${selectedPayment === 'gpay' ? 'border-amber-500 bg-amber-500' : 'border-gray-300 dark:border-app-border'}`}>
            {selectedPayment === 'gpay' && <div className="w-2 h-2 rounded-full bg-white" />}
          </div>
        </div>

        {/* Other Local Payment Options */}
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: 'click' as const, name: 'Click Up', icon: CreditCard, color: 'text-blue-500' },
            { id: 'payme' as const, name: 'Payme', icon: CreditCard, color: 'text-teal-500' },
            { id: 'paynet' as const, name: 'Paynet', icon: CreditCard, color: 'text-purple-600' },
            { id: 'card' as const, name: 'Karta (Uzcard/Humo)', icon: CreditCard, color: 'text-indigo-500' },
            { id: 'cash' as const, name: lang === 'uz' ? 'Naqd pul' : 'Наличные', icon: Banknote, color: 'text-brand-700 dark:text-brand-400' },
          ].map((item) => {
            const isSelected = selectedPayment === item.id;
            const Icon = item.icon;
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
                <Icon className={`w-4 h-4 ${item.color}`} />
                <span className="text-xs">{item.name}</span>
              </button>
            );
          })}
        </div>

        {/* Selected Payment System Description Banner */}
        <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-app-raised/80 border border-gray-100 dark:border-app-border flex items-center justify-between text-xs">
          <span className="font-semibold text-gray-800 dark:text-app-text">
            {selectedPayment === 'gpay' && '⚡ Google Pay: Face ID / Barmoq izi bilan 1 bosishda to\'lov'}
            {selectedPayment === 'click' && '🔵 Click Up: Click ilovasi, QR-kod yoki veb-shlyuz'}
            {selectedPayment === 'payme' && '🟢 Payme: Payme ilovasi, QR-kod va keshbek'}
            {selectedPayment === 'paynet' && '🟣 Paynet: Paynet terminallari yoki mobil to\'lov'}
            {selectedPayment === 'card' && '💳 Karta: Uzcard / Humo SMS tasdiqlash bilan'}
            {selectedPayment === 'cash' && '💵 Naqd pul: Kuryer taomni topshirganda'}
          </span>
          <span className="text-xs font-bold text-brand-700 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/50 px-2 py-0.5 rounded-md border border-brand-200 dark:border-brand-800">
            Tayyor ✓
          </span>
        </div>
      </div>

      {/* J-Coins Gamified Redemption (Uzum Tezkor / EVOS style) */}
      {user.coins > 0 && (
        <div className="bg-white dark:bg-app-surface p-3.5 rounded-2xl border border-amber-200 dark:border-amber-900/40 shadow-xs space-y-2.5 transition-colors">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center font-bold">
                <Coins className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-gray-900 dark:text-white flex items-center space-x-1.5">
                  <span>Jangoo Coin Chegirmasi</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-xs font-extrabold">
                    🪙 {user.coins.toLocaleString()} J
                  </span>
                </div>
                <div className="text-xs text-gray-500 dark:text-app-muted">
                  Ushbu buyurtmada {maxCoinsDiscount.toLocaleString()} so'mgacha sarflashingiz mumkin
                </div>
              </div>
            </div>
            {useCoins && (
              <span className="text-xs font-bold text-brand-700 dark:text-brand-400">
                -{coinsDiscount.toLocaleString()} so'm
              </span>
            )}
          </div>

          {/* Quick Coin Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setUseCoins(!useCoins)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center space-x-1 ${
                useCoins
                  ? 'bg-brand-600 text-white shadow-xs'
                  : 'bg-amber-500 hover:bg-amber-600 text-white shadow-xs'
              }`}
            >
              <span>{useCoins ? "✓ Qo'llandi" : `🪙 ${Math.min(5000, maxCoinsDiscount).toLocaleString()} J sarflash`}</span>
            </button>
            {user.coins > 5000 && maxCoinsDiscount > 5000 && (
              <button
                type="button"
                onClick={() => setUseCoins(true)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                  useCoins
                    ? 'border-brand-300 bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300'
                    : 'border-gray-200 dark:border-app-border text-gray-700 dark:text-app-muted hover:bg-gray-100 dark:hover:bg-app-raised'
                }`}
              >
                Maksimal ({maxCoinsDiscount.toLocaleString()} J)
              </button>
            )}
            {useCoins && (
              <button
                type="button"
                onClick={() => setUseCoins(false)}
                className="px-2 py-1 text-xs text-red-500 hover:underline font-semibold"
              >
                Bekor qilish
              </button>
            )}
          </div>
        </div>
      )}

      {/* Courier Tip (Choypuli - Yandex Eats & Uzum Tezkor) */}
      <div className="bg-white dark:bg-app-surface p-3.5 rounded-2xl border border-gray-100 dark:border-app-border shadow-xs space-y-2.5 transition-colors">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-1.5 text-xs font-bold text-gray-800 dark:text-white">
            <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
            <span>Kuryerga choypuli (ixtiyoriy)</span>
          </div>
          {courierTip > 0 && (
            <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
              +{courierTip.toLocaleString()} so'm
            </span>
          )}
        </div>
        <p className="text-xs text-gray-500 dark:text-app-muted leading-tight">
          100% mablag' to'g'ridan-to'g'ri kuryeringiz hisobiga o'tadi
        </p>
        <div className="grid grid-cols-5 gap-1.5">
          {[0, 3000, 5000, 10000, 15000].map(tip => (
            <button
              key={tip}
              type="button"
              onClick={() => setCourierTip(tip)}
              className={`py-2 rounded-xl text-xs font-bold transition-all ${
                courierTip === tip
                  ? 'bg-rose-500 text-white shadow-xs font-black ring-2 ring-rose-400/40'
                  : 'bg-gray-50 dark:bg-app-raised text-gray-700 dark:text-app-muted border border-gray-200/80 dark:border-app-border hover:bg-gray-100'
              }`}
            >
              {tip === 0 ? "Yo'q" : `${(tip / 1000)}k`}
            </button>
          ))}
        </div>
      </div>

      {/* Eco & Contactless Delivery Preferences */}
      <div className="bg-white dark:bg-app-surface p-3.5 rounded-2xl border border-gray-100 dark:border-app-border shadow-xs space-y-3 transition-colors">
        <div className="flex items-center justify-between cursor-pointer" onClick={() => setCutleryNeeded(!cutleryNeeded)}>
          <div className="flex items-center space-x-2">
            <Utensils className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0" />
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">Asbob-anjomlar va salfetka</p>
              <p className="text-xs text-gray-400 dark:text-gray-400">Vilka, qoshiq va salfetkalar qo'shish (Eco)</p>
            </div>
          </div>
          <input 
            type="checkbox" 
            checked={cutleryNeeded} 
            onChange={e => setCutleryNeeded(e.target.checked)} 
            className="w-4 h-4 accent-brand-600 rounded cursor-pointer" 
          />
        </div>

        <div className="flex items-center justify-between pt-2.5 border-t border-gray-100 dark:border-app-border cursor-pointer" onClick={() => setLeaveAtDoor(!leaveAtDoor)}>
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">Eshik oldida qoldirish (Aloqasiz)</p>
              <p className="text-xs text-gray-400 dark:text-gray-400">Qo'ng'iroq qilmang, eshik oldiga qo'yib ketish</p>
            </div>
          </div>
          <input 
            type="checkbox" 
            checked={leaveAtDoor} 
            onChange={e => setLeaveAtDoor(e.target.checked)} 
            className="w-4 h-4 accent-indigo-600 rounded cursor-pointer" 
          />
        </div>
      </div>

      {/* Courier Note Input */}
      <div className="bg-white dark:bg-app-surface p-3.5 rounded-2xl border border-gray-100 dark:border-app-border shadow-xs">
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5">
          {lang === 'uz' ? 'Kuryer yoki oshxonaga izoh' : 'Комментарий к заказу'}
        </label>
        <input
          type="text"
          value={orderComment}
          onChange={(e) => setOrderComment(e.target.value)}
          placeholder={lang === 'uz' ? 'Podezd kodi, eshik qo\'ng\'irog\'i chalmang...' : 'Код домофона, не звонить...'}
          className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border text-xs text-gray-800 dark:text-white focus:outline-hidden focus:border-brand-500"
        />
      </div>

      {/* Price Summary Breakdown */}
      <div className="bg-white dark:bg-app-surface p-4 rounded-2xl border border-gray-100 dark:border-app-border shadow-xs space-y-2 text-xs">
        <div className="flex items-center justify-between text-gray-600 dark:text-app-muted">
          <span>{lang === 'uz' ? 'Taomlar qiymati:' : 'Стоимость блюд:'}</span>
          <span className="font-bold text-gray-900 dark:text-white">{cartSubtotal.toLocaleString()} so'm</span>
        </div>

        <div className="flex items-center justify-between text-gray-600 dark:text-app-muted">
          <span>{lang === 'uz' ? 'Yetkazib berish:' : 'Доставка:'}</span>
          <span className={`font-bold ${deliveryFee === 0 ? 'text-brand-700 dark:text-brand-400' : 'text-gray-900 dark:text-white'}`}>
            {deliveryFee === 0 ? (lang === 'uz' ? 'BEPUL' : 'БЕСПЛАТНО') : `${deliveryFee.toLocaleString()} so'm`}
          </span>
        </div>

        {discountAmount > 0 && (
          <div className="flex items-center justify-between text-brand-700 dark:text-brand-400 font-bold">
            <span>{lang === 'uz' ? 'Promokod chegirmasi:' : 'Скидка по промокоду:'}</span>
            <span>-{discountAmount.toLocaleString()} so'm</span>
          </div>
        )}

        {coinsDiscount > 0 && (
          <div className="flex items-center justify-between text-amber-600 font-bold">
            <span>{lang === 'uz' ? 'J-Coins chegirmasi:' : 'Скидка J-Coins:'}</span>
            <span>-{coinsDiscount.toLocaleString()} so'm</span>
          </div>
        )}

        {courierTip > 0 && (
          <div className="flex items-center justify-between text-rose-500 font-bold">
            <span>{lang === 'uz' ? 'Kuryerga choypuli:' : 'Чаевые курьеру:'}</span>
            <span>+{courierTip.toLocaleString()} so'm</span>
          </div>
        )}

        <div className="pt-2 border-t border-gray-100 dark:border-app-border flex items-center justify-between text-sm font-bold text-gray-900 dark:text-white">
          <span>{lang === 'uz' ? 'Jami to\'lov:' : 'Итого к оплате:'}</span>
          <span className="text-brand-700 dark:text-brand-400 text-base">{adjustedTotal.toLocaleString()} {lang === 'uz' ? 'so\'m' : 'сум'}</span>
        </div>

        <div className="pt-1 flex items-center space-x-1.5 text-xs text-amber-600 dark:text-amber-400 font-semibold">
          <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
          <span>+{Math.round(adjustedTotal * 0.05).toLocaleString()} J-Coins keshbek beriladi</span>
        </div>
      </div>

      {/* Floating Checkout Button Bar (browser only; inside Telegram the native MainButton is used) */}
      {!usesMainButton && (
        <div className="fixed bottom-[calc(58px+env(safe-area-inset-bottom))] left-0 right-0 z-20 px-4 max-w-lg mx-auto bg-white/95 dark:bg-app-surface/95 backdrop-blur-md py-2.5 border-t border-gray-100 dark:border-app-border transition-colors">
          <button
            onClick={handleCheckout}
            className="w-full py-4 rounded-2xl bg-brand-600 hover:bg-brand-700 active:scale-98 transition-all text-white font-extrabold text-base shadow-xl shadow-brand-700/30 flex items-center justify-between px-5"
          >
            <span>{lang === 'uz' ? 'Buyurtma berish' : 'Оформить заказ'}</span>
            <span>{adjustedTotal.toLocaleString()} {lang === 'uz' ? 'so\'m' : 'сум'} &rarr;</span>
          </button>
        </div>
      )}

      {/* Success Modal */}
      {lastCreatedOrder && (
        <OrderSuccessModal
          order={lastCreatedOrder}
          onClose={() => setLastCreatedOrder(null)}
        />
      )}
    </div>
  );
};
