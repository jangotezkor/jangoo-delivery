import React, { useState, useEffect } from 'react';
import { 
  X, 
  Lock, 
  User, 
  ChefHat, 
  Bike, 
  ShieldAlert, 
  KeyRound, 
  Eye, 
  EyeOff, 
  AlertCircle,
  CheckCircle2,
  Loader2,
  Sparkles,
  ArrowRight
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const StaffLoginModal: React.FC = () => {
  const { 
    isStaffLoginModalOpen, 
    setIsStaffLoginModalOpen,
    staffLoginTargetRole,
    loginAdmin,
    loginStaff,
    lang
  } = useApp();

  const [activeTab, setActiveTab] = useState<'admin' | 'restaurant' | 'courier'>('restaurant');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync tab with target role if opened from direct URL link or button
  useEffect(() => {
    if (staffLoginTargetRole === 'admin') setActiveTab('admin');
    else if (staffLoginTargetRole === 'restaurant') setActiveTab('restaurant');
    else if (staffLoginTargetRole === 'courier') setActiveTab('courier');
    setError(null);
    setLogin('');
    setPassword('');
    setSuccess(false);
  }, [staffLoginTargetRole, isStaffLoginModalOpen]);

  if (!isStaffLoginModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanLogin = login.trim();
    const cleanPassword = password.trim();

    if (!cleanLogin) {
      setError(lang === 'uz' ? 'Iltimos, loginni kiriting!' : 'Пожалуйста, введите логин!');
      return;
    }
    if (!cleanPassword) {
      setError(lang === 'uz' ? 'Iltimos, parolni kiriting!' : 'Пожалуйста, введите пароль!');
      return;
    }

    setIsSubmitting(true);

    try {
      if (activeTab === 'admin' || cleanLogin.toLowerCase() === 'jangoenter') {
        if (cleanLogin.toLowerCase() !== 'jangoenter') {
          setError(
            lang === 'uz' 
              ? "Admin roli faqat 'Jangoenter' logini bilan kirganda beriladi!" 
              : "Роль администратора выдается только при входе с логином 'Jangoenter'!"
          );
          setIsSubmitting(false);
          return;
        }

        const ok = await loginAdmin(cleanLogin, cleanPassword);
        if (ok) {
          setSuccess(true);
        } else {
          setError(
            lang === 'uz' 
              ? "Admin paroli noto'g'ri! (Login: Jangoenter)" 
              : "Неверный пароль администратора! (Логин: Jangoenter)"
          );
        }
      } else {
        const res = await loginStaff(cleanLogin, cleanPassword);
        if (res.success) {
          setSuccess(true);
        } else {
          setError(res.error || (lang === 'uz' ? "Login yoki parol noto'g'ri!" : "Неверный логин или пароль!"));
        }
      }
    } catch (err: any) {
      setError(err?.message || "Tizimga kirishda xatolik yuz berdi");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickLogin = (quickLogin: string, quickPass: string) => {
    setLogin(quickLogin);
    setPassword(quickPass);
    setError(null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div 
        className="absolute inset-0" 
        onClick={() => setIsStaffLoginModalOpen(false)} 
      />

      <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200 border border-slate-100 dark:border-slate-800 text-gray-900 dark:text-white transition-colors">
        
        {/* Top Header */}
        <div className="p-4 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center space-x-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-500/30 shadow-inner">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-sm tracking-tight text-white flex items-center space-x-1.5">
                <span>{lang === 'uz' ? 'Xizmat Xodimlari Tizimi' : 'Система персонала и управления'}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30">PRO</span>
              </h3>
              <p className="text-[11px] text-slate-400">
                {lang === 'uz' ? 'Faqat xizmat xodimlari uchun yopiq hudud' : 'Закрытая зона только для персонала'}
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsStaffLoginModalOpen(false)}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Role Selector Tabs */}
        <div className="grid grid-cols-3 p-2 bg-slate-100 dark:bg-slate-800/80 gap-1.5 border-b border-gray-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => { setActiveTab('restaurant'); setError(null); }}
            className={`py-2 px-1 rounded-xl text-xs font-black flex flex-col items-center justify-center transition-all ${
              activeTab === 'restaurant' 
                ? 'bg-amber-600 text-white shadow-sm ring-2 ring-amber-500/50' 
                : 'bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700'
            }`}
          >
            <ChefHat className="w-4 h-4 mb-1" />
            <span>Restoran</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('courier'); setError(null); }}
            className={`py-2 px-1 rounded-xl text-xs font-black flex flex-col items-center justify-center transition-all ${
              activeTab === 'courier' 
                ? 'bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-500/50' 
                : 'bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700'
            }`}
          >
            <Bike className="w-4 h-4 mb-1" />
            <span>Kuryer</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('admin'); setError(null); }}
            className={`py-2 px-1 rounded-xl text-xs font-black flex flex-col items-center justify-center transition-all ${
              activeTab === 'admin' 
                ? 'bg-purple-600 text-white shadow-sm ring-2 ring-purple-500/50' 
                : 'bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700'
            }`}
          >
            <ShieldAlert className="w-4 h-4 mb-1" />
            <span>Admin</span>
          </button>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          
          {/* Quick Login Chips based on role */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-[11px] text-gray-600 dark:text-gray-300 uppercase tracking-wider flex items-center space-x-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Tezkor kirish (1-bosish):</span>
              </span>
            </div>

            {activeTab === 'restaurant' && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleQuickLogin('rest_buvayda', 'jangoo123')}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-amber-200 dark:border-slate-700 text-amber-900 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-slate-700 text-[11px] font-bold shadow-2xs transition-all flex items-center space-x-1"
                >
                  <span>Buvayda markaz</span>
                  <span className="text-gray-400 font-mono">(jangoo123)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLogin('rest_jaloyir', 'jangoo123')}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-amber-200 dark:border-slate-700 text-amber-900 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-slate-700 text-[11px] font-bold shadow-2xs transition-all flex items-center space-x-1"
                >
                  <span>Jaloyir filiali</span>
                  <span className="text-gray-400 font-mono">(jangoo123)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLogin('rest_bachqir', 'jangoo123')}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-amber-200 dark:border-slate-700 text-amber-900 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-slate-700 text-[11px] font-bold shadow-2xs transition-all flex items-center space-x-1"
                >
                  <span>Bachqir filiali</span>
                  <span className="text-gray-400 font-mono">(jangoo123)</span>
                </button>
              </div>
            )}

            {activeTab === 'courier' && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleQuickLogin('kuryer_rustam', 'kuryer123')}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 text-indigo-900 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-700 text-[11px] font-bold shadow-2xs transition-all flex items-center space-x-1"
                >
                  <span>Rustam (#701)</span>
                  <span className="text-gray-400 font-mono">(kuryer123)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLogin('kuryer_jasur', 'kuryer123')}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 text-indigo-900 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-700 text-[11px] font-bold shadow-2xs transition-all flex items-center space-x-1"
                >
                  <span>Jasur (#702)</span>
                  <span className="text-gray-400 font-mono">(kuryer123)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLogin('kuryer_704', 'Tezkor#704')}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 text-indigo-900 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-700 text-[11px] font-bold shadow-2xs transition-all flex items-center space-x-1"
                >
                  <span>Tezkor 704</span>
                  <span className="text-gray-400 font-mono">(Tezkor#704)</span>
                </button>
              </div>
            )}

            {activeTab === 'admin' && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleQuickLogin('Jangoenter', 'Jangojony03')}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-purple-200 dark:border-slate-700 text-purple-900 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-slate-700 text-[11px] font-bold shadow-2xs transition-all flex items-center space-x-1"
                >
                  <span>Super Admin</span>
                  <span className="text-gray-400 font-mono">(Jangoenter)</span>
                </button>
              </div>
            )}
          </div>

          {/* Error Message */}
          {error && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-start space-x-2 text-red-700 dark:text-red-400 text-xs animate-shake">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Success Message */}
          {success && (
            <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center space-x-2 text-emerald-800 dark:text-emerald-300 text-xs font-bold animate-bounce">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Muvaffaqiyatli kirildi! Sahifa ochilmoqda...</span>
            </div>
          )}

          {/* Login Input */}
          <div>
            <label className="block text-xs font-extrabold text-gray-700 dark:text-gray-300 mb-1">
              {lang === 'uz' ? 'Login' : 'Логин'}
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                <User className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                placeholder={activeTab === 'admin' ? 'Jangoenter' : 'Loginni kiriting'}
                className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                required
              />
            </div>
          </div>

          {/* Password Input */}
          <div>
            <label className="block text-xs font-extrabold text-gray-700 dark:text-gray-300 mb-1">
              {lang === 'uz' ? 'Maxfiy Parol' : 'Пароль'}
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                <KeyRound className="w-4 h-4" />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting}
            className={`w-full py-3.5 px-4 rounded-2xl font-black text-xs text-white shadow-lg active:scale-98 transition-all flex items-center justify-center space-x-2 ${
              activeTab === 'admin' 
                ? 'bg-purple-600 hover:bg-purple-700 shadow-purple-600/25' 
                : activeTab === 'restaurant'
                ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/25'
                : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/25'
            } ${isSubmitting ? 'opacity-70 cursor-not-allowed' : ''}`}
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <span>{lang === 'uz' ? 'Tizimga kirish' : 'Войти в систему'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          {/* Back to Customer Button */}
          <button
            type="button"
            onClick={() => setIsStaffLoginModalOpen(false)}
            className="w-full py-2 text-xs font-bold text-gray-500 hover:text-gray-800 transition-colors text-center"
          >
            {lang === 'uz' ? '← Mijoz portaliga qaytish' : '← Вернуться в клиентский портал'}
          </button>
        </form>
      </div>
    </div>
  );
};
