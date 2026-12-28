import React, { useState, useEffect } from 'react';
import { useBackLayer } from '../../hooks/useBackStack';
import { 
  X, 
  User, 
  ArrowRight, 
  ShieldCheck, 
  Sparkles, 
  CheckCircle2, 
  AlertCircle,
  Loader2,
  Gift,
  Send,
  Zap,
  Clock,
  ExternalLink,
  KeyRound,
  Eye,
  EyeOff,
  Lock
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useLoyaltyEnabled } from '../../hooks/useLoyalty';
import { useTelegram, setClosingGuard } from '../../hooks/useTelegram';

export const UserAuthModal: React.FC = () => {
  const loyalty = useLoyaltyEnabled();
  const { 
    isAuthModalOpen, 
    setIsAuthModalOpen, 
    sendOtp, 
    verifyOtp, 
    user,
    lang,
    loginStaff,
    setIsLiveEditMode,
    setCurrentRole
  } = useApp();
  const { hapticImpact, hapticNotification, user: tgUser } = useTelegram();

  const [authMode, setAuthMode] = useState<'customer' | 'admin'>('customer');
  // Xodimlar kirishi faqat xodimlar botidagi havola (?portal=... yoki ?staff=1) orqali ko'rinadi
  const staffEntry = typeof window !== 'undefined' && /[?&](portal|staff|role)=/.test(window.location.search);
  const [adminLogin, setAdminLogin] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);

  const [step, setStep] = useState<'phone' | 'otp' | 'success'>('phone');
  const [phoneNumber, setPhoneNumber] = useState(user.phone || '+998');
  const [fullName, setFullName] = useState(user.firstName || tgUser?.first_name || '');
  const [otpCode, setOtpCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [demoCodeHint, setDemoCodeHint] = useState<string>('');
  const [sentViaTelegram, setSentViaTelegram] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number>(60);

  // Guard accidental close while the OTP code is being entered
  useEffect(() => {
    setClosingGuard('otp', isAuthModalOpen && step === 'otp');
    return () => setClosingGuard('otp', false);
  }, [step, isAuthModalOpen]);

  // Countdown timer for OTP
  useEffect(() => {
    let timer: any;
    if (step === 'otp' && countdown > 0) {
      timer = setInterval(() => {
        setCountdown(prev => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [step, countdown]);

  // Reset when modal opens
  useEffect(() => {
    if (isAuthModalOpen) {
      setErrorMessage('');
      setCountdown(60);
    }
  }, [isAuthModalOpen]);

  // System back / Escape / Telegram BackButton close this modal
  useBackLayer(isAuthModalOpen, () => setIsAuthModalOpen(false));

  if (!isAuthModalOpen) return null;

  // Format phone number to +998 (XX) XXX-XX-XX
  const handlePhoneChange = (val: string) => {
    let raw = val.replace(/[^\d+]/g, '');
    if (!raw.startsWith('+998')) {
      if (raw.startsWith('998')) {
        raw = '+' + raw;
      } else if (!raw.startsWith('+')) {
        raw = '+998' + raw;
      }
    }
    setPhoneNumber(raw);
    setErrorMessage('');
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLogin = adminLogin.trim().toLowerCase();
    const cleanPass = adminPass.trim();

    if (!cleanLogin || !cleanPass) {
      setErrorMessage(lang === 'uz' ? 'Login va parolni kiriting' : 'Введите логин и пароль');
      hapticNotification('error');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');

    // Xodim yoki admin kirishi: rolni server belgilaydi
    const staffRes = await loginStaff(cleanLogin, cleanPass);
    setIsLoading(false);
    if (staffRes.success && (staffRes.role as string) === 'admin') {
      setIsLiveEditMode(true);
    }
    if (staffRes.success) {
      hapticNotification('success');
      if (staffRes.role) setCurrentRole(staffRes.role);
      setIsAuthModalOpen(false);
      setStep('phone');
    } else {
      setErrorMessage(staffRes.error || (lang === 'uz' ? "Login yoki parol noto'g'ri!" : 'Неверный логин или пароль!'));
      hapticNotification('error');
    }
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanPhone = phoneNumber.replace(/[\s\-\(\)]/g, '');
    if (!/^\+998\d{9}$/.test(cleanPhone)) {
      setErrorMessage(
        lang === 'uz'
          ? "Iltimos, to'liq telefon raqam kiriting: +998901234567"
          : 'Пожалуйста, введите полный номер телефона: +998901234567'
      );
      hapticNotification('error');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');
    const res = await sendOtp(cleanPhone);
    setIsLoading(false);

    if (res.success) {
      hapticImpact('medium');
      // demoCode is only returned when the server runs with OTP_DEV_MODE=true
      setDemoCodeHint(res.demoCode || '');
      setOtpCode('');
      setSentViaTelegram(Boolean(res.sentViaTelegram || tgUser?.id));
      setCountdown(60);
      setStep('otp');
    } else {
      setErrorMessage(res.error || 'Xatolik yuz berdi');
      hapticNotification('error');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpCode.length < 6) {
      setErrorMessage(lang === 'uz' ? '6 xonali kodni kiriting' : 'Введите 6-значный код');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');
    const cleanPhone = phoneNumber.replace(/[\s\-\(\)]/g, '');
    const res = await verifyOtp(cleanPhone, otpCode, fullName);
    setIsLoading(false);

    if (res.success) {
      hapticNotification('success');
      setStep('success');
      setTimeout(() => {
        setIsAuthModalOpen(false);
        setStep('phone');
        setOtpCode('');
      }, 1500);
    } else {
      setErrorMessage(res.error || "Kod noto'g'ri");
      hapticNotification('error');
    }
  };

  const handleClose = () => {
    setIsAuthModalOpen(false);
    setStep('phone');
    setOtpCode('');
    setErrorMessage('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-sm bg-white dark:bg-slate-900 text-gray-900 dark:text-white rounded-3xl shadow-2xl overflow-hidden border border-gray-100 dark:border-slate-800 animate-in zoom-in-95 duration-200 transition-colors">
        
        {/* Header Ribbon / Banner */}
        <div className="bg-gradient-to-r from-emerald-600 via-teal-700 to-emerald-800 p-5 text-white relative">
          <button
            onClick={handleClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4 text-white" />
          </button>

          <div className="flex items-center space-x-2 text-emerald-200 text-xs font-bold uppercase tracking-wider mb-1">
            <ShieldCheck className="w-4 h-4 text-emerald-300" />
            <span>{lang === 'uz' ? 'Xavfsiz Kirish & Ro\'yxat' : 'Безопасный Вход'}</span>
          </div>

          <h3 className="text-xl font-black text-white">
            {step === 'otp'
              ? (lang === 'uz' ? 'Tasdiqlash kodi' : 'Код подтверждения')
              : step === 'success'
              ? (lang === 'uz' ? 'Xush kelibsiz!' : 'Добро пожаловать!')
              : (lang === 'uz' ? "Ro'yxatdan o'tish" : 'Регистрация')}
          </h3>

          <p className="text-xs text-emerald-100 mt-1 leading-relaxed">
            {step === 'otp'
              ? (lang === 'uz' ? `${phoneNumber} raqamiga yuborilgan kod` : `Код для ${phoneNumber}`)
              : step === 'success'
              ? (lang === 'uz' ? 'Muvaffaqiyatli tizimga kirdingiz' : 'Вы успешно вошли в систему')
              : (lang === 'uz' ? "Telefon raqamingiz bilan 30 soniyada kiring" : 'Быстрый и удобный вход')}
          </p>

          {/* Gift Badge */}
          {loyalty && (
            <div className="mt-3 inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-amber-400 text-amber-950 font-black text-[11px] shadow-sm">
              <Gift className="w-3.5 h-3.5" />
              <span>+10 000 J-Coins sovg'a beriladi</span>
            </div>
          )}
        </div>

        {/* Mode Switcher Tabs */}
        {staffEntry && (
        <div className="flex p-1 bg-gray-100 dark:bg-slate-800 rounded-2xl mx-5 mt-4 border border-gray-200/60 dark:border-slate-700">
          <button
            type="button"
            onClick={() => { setAuthMode('customer'); setErrorMessage(''); }}
            className={`flex-1 py-1.5 text-xs font-black rounded-xl transition-all ${
              authMode === 'customer' 
                ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs' 
                : 'text-gray-500 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            📱 {lang === 'uz' ? 'Mijoz (Telefon)' : 'Клиент (Телефон)'}
          </button>
          <button
            type="button"
            onClick={() => { setAuthMode('admin'); setErrorMessage(''); }}
            className={`flex-1 py-1.5 text-xs font-black rounded-xl transition-all ${
              authMode === 'admin' 
                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-xs' 
                : 'text-gray-500 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            🔐 {lang === 'uz' ? 'Admin / Xodimlar' : 'Админ / Персонал'}
          </button>
        </div>
        )}

        {/* Content Body */}
        <div className="p-5">
          {errorMessage && (
            <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl flex items-start space-x-2 text-red-600 dark:text-red-400 text-xs animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {authMode === 'admin' && (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div className="p-3 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 rounded-2xl text-xs text-purple-900 dark:text-purple-200 leading-relaxed">
                <span className="font-black flex items-center space-x-1.5 mb-0.5">
                  <KeyRound className="w-4 h-4 text-purple-600" />
                  <span>DevOps & Xodimlar Xizmati</span>
                </span>
                <p className="text-[11px] text-purple-700 dark:text-purple-300">
                  Faqat maxsus vakolatli admin yoki xodimlar uchun.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                  Login:
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-3 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={adminLogin}
                    onChange={(e) => setAdminLogin(e.target.value)}
                    placeholder="Login"
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-500 focus:ring-1 focus:ring-purple-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                  Maxfiy Parol:
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 w-4 h-4 text-gray-400" />
                  <input
                    type={showAdminPass ? "text" : "password"}
                    value={adminPass}
                    onChange={(e) => setAdminPass(e.target.value)}
                    placeholder="Parolni kiriting..."
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-500 focus:ring-1 focus:ring-purple-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPass(!showAdminPass)}
                    className="absolute right-3.5 top-3 text-gray-400 hover:text-gray-600"
                  >
                    {showAdminPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 active:scale-98 transition-all text-white font-black text-xs shadow-lg shadow-purple-700/20 flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" />
                    <span>Tizimga Kirish (Admin / DevOps) 🚀</span>
                  </>
                )}
              </button>
            </form>
          )}

          {authMode === 'customer' && step === 'phone' && (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                  {lang === 'uz' ? 'Ismingiz' : 'Ваше имя'}
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-3 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={lang === 'uz' ? "Ismingiz" : "Ваше имя"}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-gray-900 dark:text-white focus:outline-hidden focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                  {lang === 'uz' ? 'Telefon raqamingiz' : 'Номер телефона'}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-base">🇺🇿</span>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    placeholder="+998 90 123 45 67"
                    maxLength={13}
                    className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    required
                  />
                </div>
                
                {/* Telegram Bot Notification Pill */}
                <div className="mt-2.5 p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900/50 flex items-center justify-between text-[11px] text-sky-800 dark:text-sky-300 font-semibold">
                  <span className="flex items-center space-x-1.5">
                    <Send className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                    <span>Telegram orqali kod: @Jangoo_Tezkor_bot</span>
                  </span>
                  <a
                    href="https://t.me/Jangoo_Tezkor_bot"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center space-x-0.5 text-sky-600 dark:text-sky-400 font-bold hover:underline"
                  >
                    <span>Bot</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-98 transition-all text-white font-black text-xs shadow-lg shadow-emerald-700/20 flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>{lang === 'uz' ? 'Tasdiqlash kodini olish' : 'Получить код'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {step === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              
              {/* Telegram Delivery Notice */}
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-2xl flex items-start space-x-2.5 text-emerald-900 dark:text-emerald-200 text-xs">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 font-bold shadow-xs">
                  <Send className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-extrabold text-[12px] text-emerald-950 dark:text-emerald-100">
                    {sentViaTelegram ? 'Telegram botga kod yuborildi ✈️' : 'Tasdiqlash kodi tayyor'}
                  </p>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5 leading-snug">
                    Kodni <span className="font-bold">Telegram botimizdagi</span> xabardan oling.
                  </p>
                </div>
              </div>

              {/* 6-Digit Code Input */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5 text-center">
                  {lang === 'uz' ? '6 xonali tasdiqlash kodi' : '6-значный проверочный код'}
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="• • • • • •"
                  autoFocus
                  className="w-full text-center py-3 text-3xl font-black tracking-widest rounded-2xl border-2 border-emerald-500 bg-emerald-50/30 dark:bg-emerald-950/20 text-emerald-950 dark:text-emerald-300 focus:outline-hidden"
                />

                {/* Dev-mode only: the server returns the code when OTP_DEV_MODE=true */}
                {demoCodeHint && (
                  <div className="mt-2.5 p-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl text-center">
                    <button
                      type="button"
                      onClick={() => setOtpCode(demoCodeHint)}
                      className="text-xs font-bold text-amber-800 dark:text-amber-300 hover:underline flex items-center justify-center space-x-1.5 w-full"
                    >
                      <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                      <span>Dev kod: <strong className="font-mono font-black text-sm underline">{demoCodeHint}</strong> (1-klikda to'ldirish)</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Countdown & Resend */}
              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => setStep('phone')}
                  className="text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white font-semibold"
                >
                  &larr; {lang === 'uz' ? "Raqamni o'zgartirish" : 'Изменить номер'}
                </button>
                
                {countdown > 0 ? (
                  <span className="text-gray-400 dark:text-slate-500 flex items-center space-x-1 text-[11px]">
                    <Clock className="w-3 h-3" />
                    <span>Qayta yuborish ({countdown}s)</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSendOtp()}
                    className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline"
                  >
                    {lang === 'uz' ? 'Qayta yuborish' : 'Отправить снова'}
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={isLoading || otpCode.length < 6}
                className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-98 transition-all text-white font-black text-xs shadow-lg shadow-emerald-700/20 flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{lang === 'uz' ? 'Tasdiqlash va kirish' : 'Подтвердить и войти'}</span>
                  </>
                )}
              </button>
            </form>
          )}

          {step === 'success' && (
            <div className="py-6 text-center space-y-3">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Sparkles className="w-8 h-8 text-emerald-600 dark:text-emerald-400 animate-bounce" />
              </div>
              <h4 className="text-base font-black text-gray-900 dark:text-white">
                {lang === 'uz' ? "Tabriklaymiz! Siz ro'yxatdan o'tdingiz" : 'Поздравляем с регистрацией!'}
              </h4>
              {loyalty && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-2xl inline-block text-center">
                  <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                    🎁 +10 000 J-Coins hisobingizga qo'shildi!
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Privacy Note */}
          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-slate-800 flex items-center justify-center space-x-1.5 text-[10px] text-gray-400 dark:text-gray-500">
            <ShieldCheck className="w-3.5 h-3.5 text-gray-400" />
            <span>Kiberxavfsizlik va Telegram shifrlangan protokol</span>
          </div>

        </div>

      </div>
    </div>
  );
};
