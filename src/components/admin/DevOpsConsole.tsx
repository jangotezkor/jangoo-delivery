import React, { useState, useEffect } from 'react';
import { 
  Key, 
  Database, 
  Download, 
  Play, 
  Check, 
  AlertTriangle, 
  RefreshCw, 
  ShieldAlert
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useLoyaltyEnabled } from '../../hooks/useLoyalty';
import { setStaffToken } from '../../utils/apiAuth';
import { ConfirmDialog } from '../staff/StaffUi';

export const DevOpsConsole: React.FC = () => {
  const { appSettings, updateAppSettings } = useApp();
  const loyalty = useLoyaltyEnabled();
  const [confirmMaintenance, setConfirmMaintenance] = useState(false);

  // Admin Credentials Change State
  const [currentPass, setCurrentPass] = useState('');
  const [newLogin, setNewLogin] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [credStatus, setCredStatus] = useState<{ type: 'idle' | 'loading' | 'success' | 'error'; message?: string }>({ type: 'idle' });

  // SQL Runner State
  const [sqlQuery, setSqlQuery] = useState<string>('SELECT id, customer_name, total, status, address, date FROM orders ORDER BY created_at DESC LIMIT 15;');
  const [sqlResults, setSqlResults] = useState<any[] | null>(null);
  const [sqlDuration, setSqlDuration] = useState<number | null>(null);
  const [sqlChanges, setSqlChanges] = useState<number | null>(null);
  const [sqlError, setSqlError] = useState<string | null>(null);
  const [isExecutingSql, setIsExecutingSql] = useState(false);

  // Health Stats State
  const [stats, setStats] = useState<any>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // SQL Presets
  const sqlPresets = [
    { label: "Buyurtmalar", sql: "SELECT id, customer_name, total, status, address, date FROM orders ORDER BY created_at DESC LIMIT 15;" },
    { label: "Filiallar", sql: "SELECT id, name_uz, address_uz, phone, status FROM branches;" },
    { label: "Taomlar", sql: "SELECT id, title_uz, price, old_price, in_stock FROM products LIMIT 20;" },
    { label: "Mijozlar", sql: `SELECT id, phone, name${loyalty ? ', coins' : ''} FROM users LIMIT 15;` },
    { label: "Tizim Sozlamalari", sql: "SELECT * FROM app_settings;" },
    { label: "Audit Tarixi", sql: "SELECT id, role, actor_name, action, details FROM audit_logs ORDER BY created_at DESC LIMIT 15;" },
  ];

  // Fetch Server Stats
  const loadStats = async () => {
    setIsLoadingStats(true);
    try {
      setStatsError(null);
      const res = await fetch('/api/admin/devops/stats');
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setStats(data);
      } else {
        setStatsError(data?.error || `Server holatini olib bo'lmadi (${res.status})`);
      }
    } catch {
      setStatsError("Internet yo'q yoki server javob bermadi");
    } finally {
      setIsLoadingStats(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  // Run SQL Query
  const handleExecuteSql = async () => {
    if (!sqlQuery.trim()) return;
    setIsExecutingSql(true);
    setSqlError(null);
    setSqlResults(null);

    try {
      const res = await fetch('/api/admin/devops/sql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: sqlQuery.trim() })
      });
      const data = await res.json();

      if (data.success) {
        setSqlResults(data.results || []);
        setSqlDuration(data.durationMs);
        setSqlChanges(data.changes);
        loadStats();
      } else {
        setSqlError(data.error || "SQL so'rovini bajarishda xatolik");
      }
    } catch (err: any) {
      setSqlError(err?.message || "Tarmoq xatosi");
    } finally {
      setIsExecutingSql(false);
    }
  };

  // Change Admin Credentials
  const handleChangeCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPass || !newLogin || !newPass) {
      setCredStatus({ type: 'error', message: "Barcha maydonlarni to'ldiring!" });
      return;
    }
    if (newPass !== confirmPass) {
      setCredStatus({ type: 'error', message: "Yangi parollar mos kelmadi!" });
      return;
    }

    setCredStatus({ type: 'loading' });

    try {
      const res = await fetch('/api/admin/change-credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPass,
          newLogin: newLogin.trim(),
          newPass: newPass.trim()
        })
      });
      const data = await res.json();

      if (data.success) {
        if (data.token) setStaffToken(data.token);
        setCredStatus({ type: 'success', message: "Admin login va paroli muvaffaqiyatli o'zgartirildi! Yangi ma'lumotlar saqlandi." });
        setCurrentPass('');
        setNewPass('');
        setConfirmPass('');
      } else {
        setCredStatus({ type: 'error', message: data.error || "Xatolik yuz berdi" });
      }
    } catch (err: any) {
      setCredStatus({ type: 'error', message: err?.message || "Server bilan aloqa uzildi" });
    }
  };

  // Export Full Database Zaxira nusxa
  const handleExportBackup = async () => {
    try {
      setExportError(null);
      const res = await fetch('/api/admin/devops/export');
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setExportError(body?.error || `Zaxira nusxasini yuklab bo'lmadi (${res.status})`);
        return;
      }
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jangoo_db_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError("Zaxira nusxasini yuklab bo'lmadi. Internetni tekshiring");
    }
  };

  return (
    <div className="space-y-6">
      
      {/* 1. Status card */}
      <div className="p-4 bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-2xl border border-gray-200 dark:border-slate-700 flex flex-col gap-3">
        <div>
          <h3 className="text-lg font-bold">Tizim holati</h3>
          <p className="text-sm text-gray-600 dark:text-slate-400 mt-1">
            Server holati, ma'lumotlar bazasi so'rovlari, admin paroli va zaxira nusxa. Faqat admin ko'radi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadStats}
            disabled={isLoadingStats}
            className="min-h-[44px] px-4 border border-gray-300 dark:border-slate-600 rounded-xl text-sm font-bold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${isLoadingStats ? 'animate-spin motion-reduce:animate-none' : ''}`} />
            <span>Yangilash</span>
          </button>
          <button
            type="button"
            onClick={handleExportBackup}
            className="min-h-[44px] px-4 bg-brand-700 hover:bg-brand-800 text-white rounded-xl text-sm font-bold flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>Zaxira nusxa</span>
          </button>
        </div>
      </div>

      {(statsError || exportError) && (
        <div role="alert" className="p-3 rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-300">
          {exportError || statsError}
        </div>
      )}

      {/* 2. System Health & Database Counts Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs">
          <span className="text-xs text-gray-400 uppercase font-black block">Server</span>
          <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 mt-0.5 flex items-center space-x-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse motion-reduce:animate-none" />
            <span>Ishlayapti</span>
          </span>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs">
          <span className="text-xs text-gray-400 uppercase font-black block">Buyurtmalar</span>
          <span className="text-sm font-black text-gray-900 dark:text-white mt-0.5 block">
            {stats?.counts?.orders ?? '...'} ta
          </span>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs">
          <span className="text-xs text-gray-400 uppercase font-black block">Taomlar</span>
          <span className="text-sm font-black text-gray-900 dark:text-white mt-0.5 block">
            {stats?.counts?.products ?? '...'} ta
          </span>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs">
          <span className="text-xs text-gray-400 uppercase font-black block">Xodimlar</span>
          <span className="text-sm font-black text-amber-600 dark:text-amber-400 mt-0.5 block">
            {stats?.counts?.staff ?? '...'} ta
          </span>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs">
          <span className="text-xs text-gray-400 uppercase font-black block">Filiallar</span>
          <span className="text-sm font-black text-blue-600 dark:text-blue-400 mt-0.5 block">
            {stats?.counts?.branches ?? '...'} ta
          </span>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs">
          <span className="text-xs text-gray-400 uppercase font-black block">Mijozlar</span>
          <span className="text-sm font-black text-brand-700 dark:text-brand-400 mt-0.5 block">
            {stats?.counts?.users ?? '...'} ta
          </span>
        </div>
      </div>

      {/* 3. Emergency Maintenance Mode Switcher */}
      <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
        appSettings.maintenanceMode 
          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200' 
          : 'bg-white dark:bg-slate-900 border-gray-100 dark:border-slate-800 text-gray-900 dark:text-white'
      }`}>
        <div className="flex items-center space-x-3 min-w-0">
          <div className="w-10 h-10 shrink-0 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-black">Texnik ishlar rejimi</h4>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              Yoqilsa, mijozlar ilovada xabar ko'radi va yangi buyurtma bera olmaydi. Mavjud buyurtmalar davom etadi.
            </p>
          </div>
        </div>

        <button
          onClick={() => (appSettings.maintenanceMode ? void updateAppSettings({ maintenanceMode: false }) : setConfirmMaintenance(true))}
          className={`shrink-0 min-h-[44px] px-4 py-2 rounded-xl text-xs font-black transition-all active:scale-95 shadow-xs ${
            appSettings.maintenanceMode 
              ? 'bg-amber-600 text-white hover:bg-amber-700' 
              : 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 hover:bg-gray-200'
          }`}
        >
          {appSettings.maintenanceMode ? 'Yoqilgan' : "O'chiq"}
        </button>

        <ConfirmDialog
          open={confirmMaintenance}
          title="Texnik rejim yoqilsinmi?"
          message="Yangi buyurtmalar darhol to'xtaydi. Mavjud buyurtmalar davom etadi."
          confirmLabel="Yoqish"
          cancelLabel="Ortga"
          onConfirm={async () => (await updateAppSettings({ maintenanceMode: true })).ok}
          onClose={() => setConfirmMaintenance(false)}
        />
      </div>

      {/* 4. ADMIN CREDENTIALS MANAGER (O'z login va parolini o'zgartirish) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-brand-200 dark:border-brand-900/60 shadow-xs space-y-4">
        <div className="flex items-center space-x-2 pb-3 border-b border-gray-100 dark:border-slate-800">
          <Key className="w-5 h-5 text-brand-700" />
          <div>
            <h4 className="text-sm font-black text-gray-900 dark:text-white">Admin login va paroli</h4>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              Kirish uchun yangi login va parol belgilang.
            </p>
          </div>
        </div>

        {credStatus.message && (
          <div className={`p-3 rounded-2xl text-xs font-bold flex items-center space-x-2 ${
            credStatus.type === 'success' 
              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800' 
              : 'bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300 border border-red-300 dark:border-red-800'
          }`}>
            {credStatus.type === 'success' ? <Check className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span>{credStatus.message}</span>
          </div>
        )}

        <form onSubmit={handleChangeCredentials} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
              Hozirgi Admin paroli:
            </label>
            <input
              type="password"
              value={currentPass}
              onChange={(e) => setCurrentPass(e.target.value)}
              placeholder="Kamida 10 belgi, harf va raqam"
              className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-brand-500"
              required
            />
          </div>

          <div>
            <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
              Yangi login
            </label>
            <input
              type="text"
              value={newLogin}
              onChange={(e) => setNewLogin(e.target.value)}
              placeholder="Masalan: BossAdmin"
              className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-brand-500"
              required
            />
          </div>

          <div>
            <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
              Yangi parol
            </label>
            <input
              type="password"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="Yangi maxfiy parol"
              className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-brand-500"
              required
            />
          </div>

          <div>
            <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
              Parolni takrorlang
            </label>
            <div className="flex items-center space-x-2">
              <input
                type="password"
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                placeholder="Qayta tering"
                className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-brand-500"
                required
              />
              <button
                type="submit"
                disabled={credStatus.type === 'loading'}
                className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl font-black shrink-0 shadow-md active:scale-95 transition-all"
              >
                {credStatus.type === 'loading' ? 'Saqlanmoqda...' : 'Saqlash'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* 5. INTERACTIVE LIVE SQL RUNNER & DATABASE CONSOLE */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-gray-100 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800">
          <div className="flex items-center space-x-2">
            <Database className="w-5 h-5 text-emerald-600" />
            <div>
              <h4 className="text-sm font-black text-gray-900 dark:text-white">Ma'lumotlar bazasi so'rovi</h4>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Bazaga to'g'ridan-to'g'ri SQL so'rov yuboring va natijalarni jonli jadvalda ko'ring
              </p>
            </div>
          </div>

          <button
            onClick={handleExecuteSql}
            disabled={isExecutingSql}
            className="px-5 py-2.5 bg-brand-700 hover:bg-brand-800 text-white rounded-xl text-xs font-black flex items-center space-x-1.5 shadow-lg shadow-emerald-950/20 active:scale-95 transition-all"
          >
            <Play className={`w-3.5 h-3.5 fill-white ${isExecutingSql ? 'animate-spin' : ''}`} />
            <span>{isExecutingSql ? "Bajarilmoqda..." : "So'rovni Bajarish"}</span>
          </button>
        </div>

        {/* Preset Query Chips */}
        <div className="flex flex-wrap items-center gap-2 py-1">
          <span className="text-xs font-bold text-gray-400 shrink-0">Shablonlar:</span>
          {sqlPresets.map((preset, idx) => (
            <button
              key={idx}
              onClick={() => setSqlQuery(preset.sql)}
              className="px-3 py-1 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-brand-100 dark:hover:bg-brand-950/60 text-gray-700 dark:text-slate-300 hover:text-brand-700 dark:hover:text-brand-300 border border-gray-200/80 dark:border-slate-700 text-xs font-bold shrink-0 transition-all active:scale-95"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* SQL Input Area */}
        <div className="relative">
          <textarea
            rows={4}
            value={sqlQuery}
            onChange={(e) => setSqlQuery(e.target.value)}
            placeholder="SELECT * FROM orders LIMIT 10;"
            className="w-full font-mono text-xs p-3.5 rounded-2xl bg-slate-950 text-emerald-400 border border-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
          />
        </div>

        {/* Error message */}
        {sqlError && (
          <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 rounded-2xl text-xs text-red-700 dark:text-red-300 font-mono">
            <strong>Xatolik:</strong> {sqlError}
          </div>
        )}

        {/* Query Results Meta */}
        {sqlResults !== null && (
          <div className="flex items-center justify-between text-xs text-gray-500 dark:text-slate-400 pt-1">
            <span>
              Topilgan natijalar: <strong className="text-gray-900 dark:text-white">{sqlResults.length} ta qator</strong>
              {sqlChanges !== null && sqlChanges > 0 && ` (${sqlChanges} ta qator o'zgartirildi)`}
            </span>
            {sqlDuration !== null && (
              <span className="font-mono text-emerald-600 dark:text-emerald-400">
                Vaqt: {sqlDuration} ms
              </span>
            )}
          </div>
        )}

        {/* Data Table */}
        {sqlResults && sqlResults.length > 0 && (
          <div className="overflow-x-auto max-h-96 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-2xs">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead className="bg-gray-100 dark:bg-slate-800 sticky top-0 text-gray-700 dark:text-slate-300">
                <tr>
                  {Object.keys(sqlResults[0]).map((key) => (
                    <th key={key} className="p-2.5 font-bold border-b border-gray-200 dark:border-slate-700">
                      {key}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                {sqlResults.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-brand-50/50 dark:hover:bg-slate-800/50 transition-colors">
                    {Object.values(row).map((val: any, cIdx) => (
                      <td key={cIdx} className="p-2.5 text-gray-900 dark:text-slate-200 max-w-xs truncate">
                        {typeof val === 'object' ? JSON.stringify(val) : String(val ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {sqlResults && sqlResults.length === 0 && !sqlError && (
          <div className="p-8 text-center text-xs text-gray-400 bg-gray-50 dark:bg-slate-850 rounded-2xl border border-dashed border-gray-200 dark:border-slate-800">
            Natija bo'sh (Hech qanday ma'lumot topilmadi)
          </div>
        )}
      </div>

    </div>
  );
};
