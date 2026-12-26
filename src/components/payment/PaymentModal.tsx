import React, { useState, useEffect } from 'react';
import { useBackLayer } from '../../hooks/useBackStack';
import { 
  X, 
  CreditCard, 
  ShieldCheck, 
  ExternalLink, 
  CheckCircle2, 
  AlertCircle,
  Loader2,
  Lock,
  ArrowRight,
  Zap,
  Sparkles,
  Check
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useTelegram } from '../../hooks/useTelegram';
import { PaymentMethod } from '../../types';

export const PaymentModal: React.FC = () => {
  const { 
    isPaymentModalOpen, 
    setIsPaymentModalOpen, 
    activeOrderForPayment, 
    setActiveOrderForPayment,
    getCheckoutUrl, 
    initiateCardPayment, 
    verifyCardPayment,
    processGPayPayment,
    processDirectPayment,
    setActiveTab,
    cartTotal,
    lang 
  } = useApp();
  const { hapticImpact, hapticNotification } = useTelegram();

  // Active payment provider tab
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('gpay');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [paymentSuccess, setPaymentSuccess] = useState<boolean>(false);
  const [successProvider, setSuccessProvider] = useState<string>('');

  // Card Payment States
  const [cardStep, setCardStep] = useState<'card_input' | 'sms_input' | 'success'>('card_input');
  const [cardNumber, setCardNumber] = useState<string>('8600 1234 5678 9012');
  const [expireDate, setExpireDate] = useState<string>('12/28');
  const [smsCode, setSmsCode] = useState<string>('');
  const [demoSms, setDemoSms] = useState<string | null>(null);
  const [maskedCardPan, setMaskedCardPan] = useState<string>('8600 **** **** 9012');

  // Checkout URL & Deep link
  const [checkoutUrl, setCheckoutUrl] = useState<string>('');
  const [deepLink, setDeepLink] = useState<string>('');

  // Fallback order total
  const orderAmount = activeOrderForPayment ? activeOrderForPayment.total : (cartTotal || 45000);
  const orderId = activeOrderForPayment ? activeOrderForPayment.id : 'JG-1001';

  useEffect(() => {
    if (activeOrderForPayment) {
      const method = (activeOrderForPayment.paymentMethod as PaymentMethod) || 'gpay';
      setSelectedMethod(method);
      setCardStep('card_input');
      setErrorMessage('');
      setPaymentSuccess(false);

      if (method === 'click' || method === 'payme' || method === 'paynet') {
        loadCheckoutUrl(method, activeOrderForPayment.id, activeOrderForPayment.total);
      }
    }
  }, [activeOrderForPayment]);

  // System back / Escape / Telegram BackButton close this modal
  useBackLayer(isPaymentModalOpen, () => {
    if (loading) return false;
    setIsPaymentModalOpen(false);
  });

  if (!isPaymentModalOpen) return null;

  const loadCheckoutUrl = async (provider: 'click' | 'payme' | 'paynet', ordId: string, amount: number) => {
    setLoading(true);
    setErrorMessage('');
    const res = await getCheckoutUrl(ordId, provider, amount);
    setLoading(false);
    if (res) {
      setCheckoutUrl(res.checkoutUrl);
      setDeepLink(res.deepLink || '');
    } else {
      setCheckoutUrl(`https://my.click.uz/pay?order_id=${ordId}&amount=${amount}`);
      setDeepLink(`click://pay?order_id=${ordId}&amount=${amount}`);
    }
  };

  const handleMethodSwitch = (method: PaymentMethod) => {
    setSelectedMethod(method);
    setErrorMessage('');
    setPaymentSuccess(false);
    if (method === 'click' || method === 'payme' || method === 'paynet') {
      loadCheckoutUrl(method, orderId, orderAmount);
    }
  };

  // Direct In-App Instant Payment Processor
  const handleDirectPay = async (provider: 'gpay' | 'click' | 'payme' | 'paynet') => {
    setLoading(true);
    setErrorMessage('');
    hapticImpact('heavy');

    const res = provider === 'gpay' 
      ? await processGPayPayment(orderId, orderAmount)
      : await processDirectPayment(orderId, provider, orderAmount);

    setLoading(false);

    if (res.success) {
      hapticNotification('success');
      setSuccessProvider(provider.toUpperCase());
      setPaymentSuccess(true);
      setTimeout(() => {
        setIsPaymentModalOpen(false);
        setActiveOrderForPayment(null);
        setActiveTab('orders'); // Auto-navigate to orders tracking
      }, 1600);
    } else {
      setErrorMessage(res.error || "To'lovni amalga oshirishda xatolik yuz berdi");
      hapticNotification('error');
    }
  };

  // Format Card Number (XXXX XXXX XXXX XXXX)
  const handleCardNumberChange = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 16);
    const parts = raw.match(/[\s\S]{1,4}/g) || [];
    setCardNumber(parts.join(' '));
    setErrorMessage('');
  };

  // Format Expiration Date (MM/YY)
  const handleExpireChange = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 4);
    if (raw.length >= 3) {
      setExpireDate(`${raw.slice(0, 2)}/${raw.slice(2, 4)}`);
    } else {
      setExpireDate(raw);
    }
    setErrorMessage('');
  };

  // Auto-fill Test Card
  const handleFillTestCard = () => {
    setCardNumber('8600 1234 5678 9012');
    setExpireDate('12/28');
    setErrorMessage('');
  };

  // Initiate Card Payment
  const handleInitiateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCard = cardNumber.replace(/\D/g, '');
    if (cleanCard.length !== 16) {
      setErrorMessage(lang === 'uz' ? "Karta raqami 16 ta raqam bo'lishi kerak!" : 'Номер карты должен содержать 16 цифр!');
      hapticNotification('error');
      return;
    }
    if (!/^\d{2}\/\d{2}$/.test(expireDate)) {
      setErrorMessage(lang === 'uz' ? "Amal qilish muddatini MM/YY formatida kiriting!" : 'Введите срок действия в формате MM/YY!');
      hapticNotification('error');
      return;
    }

    setLoading(true);
    setErrorMessage('');
    const res = await initiateCardPayment(orderId, cleanCard, expireDate);
    setLoading(false);

    if (res.success) {
      hapticImpact('medium');
      setMaskedCardPan(res.maskedCard || `${cleanCard.slice(0, 4)} **** **** ${cleanCard.slice(-4)}`);
      setDemoSms(res.demoSmsCode || null);
      setSmsCode('');
      setCardStep('sms_input');
    } else {
      setErrorMessage(res.error || "Karta orqali to'lov boshlashda xatolik");
      hapticNotification('error');
    }
  };

  // Verify Card SMS
  const handleVerifySms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsCode || smsCode.length < 4) {
      setErrorMessage(lang === 'uz' ? 'SMS kodni to\'liq kiriting!' : 'Введите полный SMS код!');
      return;
    }

    setLoading(true);
    setErrorMessage('');
    const res = await verifyCardPayment(orderId, smsCode);
    setLoading(false);

    if (res.success) {
      hapticNotification('success');
      setSuccessProvider('UZCARD / HUMO');
      setPaymentSuccess(true);
      setTimeout(() => {
        setIsPaymentModalOpen(false);
        setActiveOrderForPayment(null);
        setActiveTab('orders');
      }, 1600);
    } else {
      setErrorMessage(res.error || 'SMS kod noto\'g\'ri!');
      hapticNotification('error');
    }
  };

  // Detect card brand
  const getCardBrand = (pan: string) => {
    const raw = pan.replace(/\D/g, '');
    if (raw.startsWith('8600')) return { name: 'Uzcard', color: 'bg-blue-600 text-white' };
    if (raw.startsWith('9860')) return { name: 'Humo', color: 'bg-amber-500 text-white' };
    if (raw.startsWith('4')) return { name: 'Visa', color: 'bg-indigo-600 text-white' };
    if (raw.startsWith('5')) return { name: 'Mastercard', color: 'bg-red-600 text-white' };
    return { name: 'Bank Kartasi', color: 'bg-gray-700 text-white' };
  };

  const cardBrand = getCardBrand(cardNumber);

  const handleClose = () => {
    setIsPaymentModalOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-sm bg-white dark:bg-app-surface text-gray-900 dark:text-white rounded-3xl shadow-2xl overflow-hidden border border-gray-100 dark:border-app-border animate-in zoom-in-95 duration-200 transition-colors">
        
        {/* Header Ribbon */}
        <div className="bg-gradient-to-r from-brand-800 via-teal-900 to-slate-950 p-5 text-white relative">
          <button
            onClick={handleClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4 text-white" />
          </button>

          <div className="flex items-center space-x-2 text-brand-300 text-xs font-bold uppercase tracking-wider mb-1">
            <Lock className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400" />
            <span>{lang === 'uz' ? 'Xavfsiz To\'lov Shlyuzi' : 'Безопасная Оплата'}</span>
          </div>

          <div className="flex items-baseline justify-between mt-1">
            <h3 className="text-xl font-black text-white">
              {orderId}
            </h3>
            <span className="text-lg font-black text-amber-700 dark:text-amber-400">
              {orderAmount.toLocaleString('ru-RU')} {lang === 'uz' ? 'so\'m' : 'сум'}
            </span>
          </div>

          <p className="text-xs text-brand-200 mt-0.5">
            JanGO Tezkor • Onlayn To'lov Tizimi
          </p>
        </div>

        {/* Payment Providers Selector Tabs */}
        <div className="p-2.5 bg-gray-50 dark:bg-app-raised/80 border-b border-gray-100 dark:border-app-border flex space-x-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'gpay' as const, name: 'Google Pay' },
            { id: 'click' as const, name: 'Click Up' },
            { id: 'payme' as const, name: 'Payme' },
            { id: 'paynet' as const, name: 'Paynet' },
            { id: 'card' as const, name: 'Karta (Uzcard/Humo)' },
          ].map(p => (
            <button
              key={p.id}
              onClick={() => handleMethodSwitch(p.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                selectedMethod === p.id
                  ? 'bg-slate-900 dark:bg-brand-600 text-white shadow-xs ring-2 ring-slate-800 dark:ring-brand-500'
                  : 'bg-white dark:bg-app-raised text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-app-border hover:bg-gray-100 dark:hover:bg-app-hover'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div className="p-5">
          {errorMessage && (
            <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl flex items-start space-x-2 text-red-600 dark:text-red-400 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* PAYMENT SUCCESS SCREEN */}
          {paymentSuccess ? (
            <div className="py-6 text-center space-y-3 animate-in zoom-in-95">
              <div className="w-16 h-16 mx-auto rounded-full bg-brand-100 dark:bg-brand-950/60 text-brand-700 dark:text-brand-400 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-brand-700 dark:text-brand-400" />
              </div>
              <h4 className="text-base font-black text-gray-900 dark:text-white">
                {successProvider} orqali to'lov qabul qilindi! 🎉
              </h4>
              <p className="text-xs text-brand-700 dark:text-brand-400 font-semibold">
                Oshxona buyurtmangizni tayyorlashni boshladi.
              </p>
              <div className="pt-2 text-xs text-gray-400">
                Buyurtmalar sahifasiga o'tilmoqda...
              </div>
            </div>
          ) : (
            <>
              {/* GOOGLE PAY TAB */}
              {selectedMethod === 'gpay' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 via-gray-900 to-slate-950 text-white shadow-lg space-y-3 border border-slate-800">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-black text-lg tracking-wide flex items-center">
                          <span className="text-blue-400">G</span>
                          <span className="text-red-400">o</span>
                          <span className="text-yellow-400">o</span>
                          <span className="text-blue-400">g</span>
                          <span className="text-green-400">l</span>
                          <span className="text-red-400">e</span>
                          <span className="ml-1.5 text-white font-bold">Pay</span>
                        </span>
                      </div>
                      <span className="text-xs bg-brand-500/20 text-brand-700 dark:text-brand-400 border border-brand-500/30 px-2.5 py-0.5 rounded-full font-bold">
                        Tayyor ✓
                      </span>
                    </div>

                    <div className="pt-1 flex items-center justify-between text-xs text-gray-300">
                      <div className="flex items-center space-x-2">
                        <CreditCard className="w-4 h-4 text-brand-700 dark:text-brand-400" />
                        <span className="font-mono">•••• 8820 (Ulangan karta)</span>
                      </div>
                      <ShieldCheck className="w-4 h-4 text-brand-700 dark:text-brand-400" />
                    </div>

                    <div className="text-xs text-gray-400 pt-1 border-t border-gray-800">
                      Karta ma'lumotlari Google Pay shifrlash orqali to'liq himoyalangan.
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDirectPay('gpay')}
                    disabled={loading}
                    className="w-full py-4 rounded-2xl bg-black hover:bg-gray-900 active:scale-98 transition-all text-white font-bold text-sm shadow-xl flex items-center justify-center space-x-2.5 border border-gray-800 disabled:opacity-60"
                  >
                    {loading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <>
                        <Zap className="w-4 h-4 text-amber-700 dark:text-amber-400 fill-amber-400" />
                        <span>Google Pay bilan to'lash ({orderAmount.toLocaleString('ru-RU')} so'm)</span>
                      </>
                    )}
                  </button>

                  <p className="text-xs text-center text-gray-500 dark:text-gray-400">
                    Tugmani bosish bilan to'lov 1 soniyada yechiladi
                  </p>
                </div>
              )}

              {/* CLICK TAB */}
              {selectedMethod === 'click' && (
                <div className="space-y-4 text-center">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 flex items-center justify-center text-blue-600 dark:text-blue-400 shadow-sm">
                    <CreditCard className="w-7 h-7" />
                  </div>
                  <div>
                    <h4 className="font-black text-base text-gray-900 dark:text-white">Click Up orqali to'lash</h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      Bir zumda kartadan to'lovni tasdiqlang
                    </p>
                  </div>

                  {/* QR Code Simulation */}
                  <div className="w-32 h-32 mx-auto p-2 bg-white rounded-2xl border-2 border-blue-200 shadow-md flex items-center justify-center">
                    <svg viewBox="0 0 100 100" className="w-full h-full text-blue-900">
                      <rect width="100" height="100" fill="white" />
                      <path d="M10,10 h25 v25 h-25 z M65,10 h25 v25 h-25 z M10,65 h25 v25 h-25 z" fill="#1e40af" />
                      <rect x="15" y="15" width="15" height="15" fill="white" />
                      <rect x="70" y="15" width="15" height="15" fill="white" />
                      <rect x="15" y="70" width="15" height="15" fill="white" />
                      <rect x="18" y="18" width="9" height="9" fill="#1e40af" />
                      <rect x="73" y="18" width="9" height="9" fill="#1e40af" />
                      <rect x="18" y="73" width="9" height="9" fill="#1e40af" />
                      <circle cx="50" cy="50" r="10" fill="#2563eb" />
                    </svg>
                  </div>
                  <span className="text-xs text-gray-400 block font-semibold">Click ilovasi orqali skaner qiling</span>

                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleDirectPay('click')}
                      disabled={loading}
                      className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-98 transition-all text-white font-bold text-xs shadow-lg shadow-blue-600/30 flex items-center justify-center space-x-2 disabled:opacity-60"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
                          <span>Click orqali to'lash ({orderAmount.toLocaleString('ru-RU')} so'm)</span>
                        </>
                      )}
                    </button>

                    <a
                      href={deepLink || checkoutUrl || `https://my.click.uz`}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-2.5 rounded-xl border border-gray-200 dark:border-app-border text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-app-raised flex items-center justify-center space-x-1.5 transition-colors"
                    >
                      <span>Click ilovasini ochish</span>
                      <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
                    </a>
                  </div>
                </div>
              )}

              {/* PAYME TAB */}
              {selectedMethod === 'payme' && (
                <div className="space-y-4 text-center">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-900 flex items-center justify-center text-teal-600 dark:text-teal-400 shadow-sm">
                    <CreditCard className="w-7 h-7" />
                  </div>
                  <div>
                    <h4 className="font-black text-base text-gray-900 dark:text-white">Payme orqali to'lash</h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      Payme to'lov tizimi orqali to'lov
                    </p>
                  </div>

                  {/* QR Code Simulation */}
                  <div className="w-32 h-32 mx-auto p-2 bg-white rounded-2xl border-2 border-teal-200 shadow-md flex items-center justify-center">
                    <svg viewBox="0 0 100 100" className="w-full h-full text-teal-900">
                      <rect width="100" height="100" fill="white" />
                      <path d="M10,10 h25 v25 h-25 z M65,10 h25 v25 h-25 z M10,65 h25 v25 h-25 z" fill="#0d9488" />
                      <rect x="15" y="15" width="15" height="15" fill="white" />
                      <rect x="70" y="15" width="15" height="15" fill="white" />
                      <rect x="15" y="70" width="15" height="15" fill="white" />
                      <rect x="18" y="18" width="9" height="9" fill="#0d9488" />
                      <rect x="73" y="18" width="9" height="9" fill="#0d9488" />
                      <rect x="18" y="73" width="9" height="9" fill="#0d9488" />
                      <circle cx="50" cy="50" r="10" fill="#14b8a6" />
                    </svg>
                  </div>
                  <span className="text-xs text-gray-400 block font-semibold">Payme kamerasi orqali skaner qiling</span>

                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleDirectPay('payme')}
                      disabled={loading}
                      className="w-full py-3.5 rounded-2xl bg-teal-600 hover:bg-teal-700 active:scale-98 transition-all text-white font-bold text-xs shadow-lg shadow-teal-600/30 flex items-center justify-center space-x-2 disabled:opacity-60"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
                          <span>Payme orqali to'lash ({orderAmount.toLocaleString('ru-RU')} so'm)</span>
                        </>
                      )}
                    </button>

                    <a
                      href={deepLink || checkoutUrl || `https://checkout.paycom.uz`}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-2.5 rounded-xl border border-gray-200 dark:border-app-border text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-app-raised flex items-center justify-center space-x-1.5 transition-colors"
                    >
                      <span>Payme ilovasini ochish</span>
                      <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
                    </a>
                  </div>
                </div>
              )}

              {/* PAYNET TAB */}
              {selectedMethod === 'paynet' && (
                <div className="space-y-4 text-center">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-900 flex items-center justify-center text-purple-600 dark:text-purple-400 shadow-sm">
                    <CreditCard className="w-7 h-7" />
                  </div>
                  <div>
                    <h4 className="font-black text-base text-gray-900 dark:text-white">Paynet orqali to'lash</h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      Paynet xizmati va terminallari orqali to'lov
                    </p>
                  </div>

                  <div className="p-3 bg-purple-50 dark:bg-purple-950/40 rounded-2xl border border-purple-200 dark:border-purple-900 text-center">
                    <span className="text-xs text-purple-600 uppercase font-bold tracking-wider">To'lov kodi (ID)</span>
                    <p className="text-lg font-mono font-black text-purple-950 dark:text-purple-300 mt-0.5">{orderId}</p>
                  </div>

                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleDirectPay('paynet')}
                      disabled={loading}
                      className="w-full py-3.5 rounded-2xl bg-purple-600 hover:bg-purple-700 active:scale-98 transition-all text-white font-bold text-xs shadow-lg shadow-purple-600/30 flex items-center justify-center space-x-2 disabled:opacity-60"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
                          <span>Paynet orqali to'lash ({orderAmount.toLocaleString('ru-RU')} so'm)</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* DIRECT CARD PAYMENT (UZCARD / HUMO) */}
              {selectedMethod === 'card' && (
                <div>
                  {cardStep === 'card_input' && (
                    <form onSubmit={handleInitiateCard} className="space-y-3.5">
                      {/* Visual Card Mock */}
                      <div className="p-4 bg-gradient-to-tr from-slate-900 to-gray-800 text-white rounded-2xl shadow-md space-y-3 border border-slate-700">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-gray-400 font-bold uppercase tracking-wider">JanGO Card Pay</span>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${cardBrand.color}`}>
                            {cardBrand.name}
                          </span>
                        </div>

                        <div className="font-mono text-base font-bold tracking-wider text-amber-200">
                          {cardNumber || '•••• •••• •••• ••••'}
                        </div>

                        <div className="flex items-center justify-between text-xs text-gray-300">
                          <span>MUDDAT: {expireDate || 'MM/YY'}</span>
                          <ShieldCheck className="w-4 h-4 text-brand-700 dark:text-brand-400" />
                        </div>
                      </div>

                      {/* Card Inputs */}
                      <div className="space-y-2.5">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                            Karta raqami (16 ta raqam)
                          </label>
                          <input
                            type="text"
                            value={cardNumber}
                            onChange={(e) => handleCardNumberChange(e.target.value)}
                            placeholder="8600 0000 0000 0000"
                            maxLength={19}
                            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-app-border bg-white dark:bg-app-raised text-xs font-mono font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-brand-500"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                            Amal qilish muddati (MM/YY)
                          </label>
                          <input
                            type="text"
                            value={expireDate}
                            onChange={(e) => handleExpireChange(e.target.value)}
                            placeholder="12/28"
                            maxLength={5}
                            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-app-border bg-white dark:bg-app-raised text-xs font-mono font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-brand-500"
                            required
                          />
                        </div>

                        <button
                          type="button"
                          onClick={handleFillTestCard}
                          className="w-full py-1.5 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300 text-xs font-bold hover:bg-amber-100 flex items-center justify-center space-x-1"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                          <span>Test kartani to'ldirish (8600 •••• 9012)</span>
                        </button>
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3.5 rounded-2xl bg-brand-600 hover:bg-brand-700 active:scale-98 transition-all text-white font-bold text-xs shadow-lg shadow-brand-700/20 flex items-center justify-center space-x-2 disabled:opacity-60"
                      >
                        {loading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <span>Davom etish (SMS kod olish)</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </form>
                  )}

                  {cardStep === 'sms_input' && (
                    <form onSubmit={handleVerifySms} className="space-y-4">
                      <div className="p-3 bg-brand-50 dark:bg-brand-950/50 border border-brand-200 dark:border-brand-800 rounded-2xl text-center space-y-1">
                        <span className="text-xs text-gray-500">Karta: {maskedCardPan}</span>
                        <p className="text-xs font-bold text-brand-900 dark:text-brand-200">
                          Telefoningizga SMS tasdiqlash kodi yuborildi
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5 text-center">
                          SMS tasdiqlash kodi
                        </label>
                        <input
                          type="text"
                          maxLength={6}
                          value={smsCode}
                          onChange={(e) => setSmsCode(e.target.value.replace(/\D/g, ''))}
                          placeholder="• • • •"
                          autoFocus
                          className="w-full text-center py-2.5 text-2xl font-black tracking-widest rounded-2xl border-2 border-brand-500 bg-white dark:bg-app-raised text-brand-900 dark:text-brand-200 focus:outline-hidden"
                        />

                        {demoSms && (
                          <button
                            type="button"
                            onClick={() => setSmsCode(demoSms)}
                            className="mt-2 text-xs text-amber-700 dark:text-amber-400 font-bold hover:underline block mx-auto"
                          >
                            ⚡ Tezkor kod: {demoSms} (Bosing)
                          </button>
                        )}
                      </div>

                      <div className="flex space-x-2">
                        <button
                          type="button"
                          onClick={() => setCardStep('card_input')}
                          className="flex-1 py-3 rounded-2xl border border-gray-200 dark:border-app-border text-gray-700 dark:text-gray-300 font-bold text-xs"
                        >
                          Orqaga
                        </button>
                        <button
                          type="submit"
                          disabled={loading || smsCode.length < 4}
                          className="flex-2 py-3 rounded-2xl bg-brand-600 hover:bg-brand-700 active:scale-98 transition-all text-white font-bold text-xs shadow-lg shadow-brand-700/20 flex items-center justify-center space-x-2 disabled:opacity-50"
                        >
                          {loading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <>
                              <Check className="w-4 h-4" />
                              <span>To'lovni tasdiqlash</span>
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </>
          )}

          {/* Security footnote */}
          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-app-border flex items-center justify-center space-x-1.5 text-xs text-gray-400">
            <Lock className="w-3.5 h-3.5" />
            <span>256-bit SSL Shifrlash • PCI DSS Standart</span>
          </div>
        </div>

      </div>
    </div>
  );
};
