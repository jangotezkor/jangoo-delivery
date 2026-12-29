import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EmptyState, LoadingState, StaffCard } from '../staff/StaffUi';
import { AdminRatings } from './AdminRatings';

type Period = 'today' | 'week' | 'month';

const PERIODS: { id: Period; label: string; days: number }[] = [
  { id: 'today', label: 'Bugun', days: 1 },
  { id: 'week', label: '7 kun', days: 7 },
  { id: 'month', label: '30 kun', days: 30 },
];

const tashkentDayStart = (nowMs: number) => {
  const offset = 5 * 3_600_000;
  return Math.floor((nowMs + offset) / 86_400_000) * 86_400_000 - offset;
};

const money = (n: number) => `${Math.round(n).toLocaleString('ru-RU')} so'm`;

/** Report of the orders the app has loaded: real sums only, no estimates or invented coefficients. */
export const AdminReport: React.FC = () => {
  const { orders, lastSyncAt, ordersSyncError } = useApp();
  const [period, setPeriod] = useState<Period>('week');

  const report = useMemo(() => {
    const days = PERIODS.find((p) => p.id === period)!.days;
    // "Bugun" is the Tashkent calendar day (UTC+5), the same rule the kitchen cashbox uses; 7/30 days count back from now
    const from = period === 'today' ? tashkentDayStart(Date.now()) : Date.now() - days * 86_400_000;
    const inPeriod = orders.filter((o) => (o.createdAt ?? o.statusTimes?.received ?? 0) >= from);
    const completed = inPeriod.filter((o) => o.status === 'completed');
    const cancelled = inPeriod.filter((o) => o.status === 'cancelled');
    const revenue = completed.reduce((s, o) => s + (o.total || 0), 0);
    const counts = new Map<string, number>();
    for (const o of inPeriod) {
      if (o.status === 'cancelled') continue;
      for (const i of o.items || []) {
        const name = i.product?.titleUz || 'Taom';
        counts.set(name, (counts.get(name) || 0) + (i.quantity || 1));
      }
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] || null;
    return {
      total: inPeriod.length,
      completed: completed.length,
      cancelled: cancelled.length,
      revenue,
      average: completed.length ? revenue / completed.length : null,
      top,
    };
  }, [orders, period]);

  const loading = orders.length === 0 && lastSyncAt === null && !ordersSyncError;

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Davr" className="flex gap-2">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={period === p.id}
            onClick={() => setPeriod(p.id)}
            className={`min-h-[44px] px-4 rounded-full text-sm font-bold border ${
              period === p.id
                ? 'bg-brand-700 border-brand-700 text-white'
                : 'bg-white dark:bg-slate-900 border-gray-300 dark:border-slate-600 text-gray-900 dark:text-slate-100'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingState rows={2} />
      ) : report.total === 0 ? (
        <EmptyState title="Bu davrda buyurtma yo'q" text="Yuklangan buyurtmalar bo'yicha" />
      ) : (
        <>
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="Tushum (yakunlangan)" value={money(report.revenue)} />
            <Stat label="Yakunlangan" value={`${report.completed} ta`} />
            <Stat label="Bekor qilingan" value={`${report.cancelled} ta`} />
            <Stat label="O'rtacha chek" value={report.average !== null ? money(report.average) : '—'} />
          </div>
          <StaffCard>
            <p className="text-sm text-gray-600 dark:text-slate-400">Eng ko'p sotilgan taom</p>
            <p className="text-lg font-bold mt-1 break-words">
              {report.top ? `${report.top[0]} (${report.top[1]} ta)` : '—'}
            </p>
          </StaffCard>
        </>
      )}
      <p className="text-sm text-gray-600 dark:text-slate-400">
        Hisob yuklangan buyurtmalar bo'yicha ({orders.length} ta). Tushum faqat yakunlangan buyurtmalardan olinadi. Hisobot buyurtma yaratilgan vaqt bo'yicha, oshxona kassasi esa yakunlangan vaqt bo'yicha sanaydi, shuning uchun raqamlar farq qilishi mumkin.
      </p>

      <AdminRatings />
    </div>
  );
};

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <StaffCard>
    <p className="text-sm text-gray-600 dark:text-slate-400">{label}</p>
    <p className="text-lg font-bold mt-1 break-words">{value}</p>
  </StaffCard>
);
