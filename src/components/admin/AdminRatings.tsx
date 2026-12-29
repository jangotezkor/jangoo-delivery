import React, { useCallback, useEffect, useState } from 'react';
import { staffRequest } from '../../utils/staffApi';
import { EmptyState, ErrorState, LoadingState, StaffCard } from '../staff/StaffUi';

interface RatingGroup {
  name: string | null;
  avg: number;
  count: number;
}

interface RatingsData {
  branches: (RatingGroup & { branchId: string | null })[];
  couriers: (RatingGroup & { courierId: string | null })[];
  latest: {
    orderId: string;
    branchName: string | null;
    foodStars: number;
    courierStars: number | null;
    comment: string;
  }[];
}

/** Customer ratings for all time; the server counts only completed orders. */
export const AdminRatings: React.FC = () => {
  const [data, setData] = useState<RatingsData | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    const r = await staffRequest<RatingsData>('/api/admin/ratings');
    if (r.ok === false) setError(r.error);
    else if (Array.isArray(r.data?.branches)) setData(r.data);
    else setError("Baholarni o'qib bo'lmadi");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="space-y-3" aria-label="Mijozlar baholari">
      <div>
        <h3 className="text-base font-bold text-gray-900 dark:text-white">Mijozlar baholari</h3>
        <p className="text-sm text-gray-600 dark:text-slate-400">Barcha vaqt uchun</p>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !data ? (
        <LoadingState rows={1} />
      ) : data.branches.length === 0 ? (
        <EmptyState title="Hozircha baho yo'q" />
      ) : (
        <>
          <Averages title="Taom (filial bo'yicha)" rows={data.branches.map(b => ({ ...b, key: b.branchId, fallback: 'Umumiy' }))} />
          {data.couriers.length > 0 && (
            <Averages title="Kuryerlar" rows={data.couriers.map(c => ({ ...c, key: c.courierId, fallback: 'Kuryer' }))} />
          )}
          {data.latest.length > 0 && (
            <StaffCard className="space-y-3">
              <p className="text-sm text-gray-600 dark:text-slate-400">Oxirgi izohlar</p>
              {data.latest.map(item => (
                <div key={item.orderId} className="text-sm">
                  <p className="font-semibold break-words">
                    #{item.orderId}
                    {item.branchName ? `, ${item.branchName}` : ''}: Taom {item.foodStars}/5
                    {item.courierStars ? `, Kuryer ${item.courierStars}/5` : ''}
                  </p>
                  <p className="break-words">{item.comment}</p>
                </div>
              ))}
            </StaffCard>
          )}
        </>
      )}
    </section>
  );
};

const Averages: React.FC<{ title: string; rows: (RatingGroup & { key: string | null; fallback: string })[] }> = ({ title, rows }) => (
  <StaffCard className="space-y-2">
    <p className="text-sm text-gray-600 dark:text-slate-400">{title}</p>
    {rows.map(row => (
      <div key={row.key ?? row.fallback} className="flex items-baseline justify-between gap-2 text-sm">
        <span className="min-w-0 break-words font-semibold">{row.name || row.fallback}</span>
        <span className="shrink-0 font-bold">
          {row.avg.toFixed(1)}/5 ({row.count} ta)
        </span>
      </div>
    ))}
  </StaffCard>
);
