import React, { useEffect, useMemo, useState } from 'react';
import { Activity, AlertCircle, Bike, ChefHat, Ellipsis, ListFilter, Map as MapIcon, Search, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useLoyaltyEnabled } from '../../hooks/useLoyalty';
import { Order, OrderStatus } from '../../types';
import { staffRequest } from '../../utils/staffApi';
import { useBackLayer } from '../../hooks/useBackStack';
import { DispecherMap, LiveCourier } from './DispecherMap';
import { isLate, useMinuteNow } from './orderLate';
import {
  StaffButton,
  StaffCard,
  StaffToast,
  ConfirmDialog,
  EmptyState,
  LoadingState,
  ErrorState,
  OfflineBanner,
  clockTime,
  formatElapsed,
  useStaffToast,
} from '../staff/StaffUi';

const PAGE = 20;
const money = (n: number) => `${n.toLocaleString('ru-RU')} so'm`;

const STATUS_UZ: Record<string, string> = {
  received: 'Yangi',
  cooking: 'Pishmoqda',
  ready: 'Tayyor',
  delivering: "Yo'lda",
  completed: 'Yakunlangan',
  cancelled: 'Bekor qilingan',
};

const STATUS_CLASS: Record<string, string> = {
  received: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  cooking: 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200',
  ready: 'bg-brand-100 text-brand-900 dark:bg-brand-950 dark:text-brand-200',
  delivering: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200',
  completed: 'bg-gray-200 text-gray-900 dark:bg-slate-800 dark:text-slate-200',
  cancelled: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
};

/** The one main action of a card: the next step of the normal flow. */
function nextStatus(o: Order): OrderStatus | null {
  switch (o.status) {
    case 'received':
      return 'cooking';
    case 'cooking':
      return 'ready';
    case 'ready':
      return o.deliveryType === 'pickup' ? 'completed' : 'delivering';
    case 'delivering':
      return 'completed';
    default:
      return null;
  }
}

function prevStatus(o: Order): OrderStatus | null {
  switch (o.status) {
    case 'cooking':
      return 'received';
    case 'ready':
      return 'cooking';
    case 'delivering':
      return 'ready';
    case 'completed':
      return o.deliveryType === 'pickup' ? 'ready' : 'delivering';
    default:
      return null;
  }
}

const MAIN_LABEL: Record<string, string> = {
  cooking: 'Pishirishga olish',
  ready: 'Tayyor',
  delivering: 'Yetkazishga berish',
  completed: 'Yakunlash',
};

const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '');

function orderTime(o: Order): string {
  const t = o.createdAt ?? o.statusTimes?.received;
  if (!t) return '';
  const d = new Date(t);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay ? clockTime(t) : `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')} ${clockTime(t)}`;
}

type Dialog =
  | { kind: 'cancel'; order: Order }
  | { kind: 'reopen'; order: Order }
  | { kind: 'back'; order: Order; to: OrderStatus }
  | { kind: 'courier'; order: Order }
  | null;

export const AdminOrders: React.FC = () => {
  const loyalty = useLoyaltyEnabled();
  const {
    orders,
    branches,
    staffAccounts,
    adminUpdateOrder,
    cancelOrder,
    ordersSyncError,
    lastSyncAt,
    refreshOrders,
    appSettings,
  } = useApp();
  const estMinutes = appSettings.estimatedDeliveryMinutes || 30;
  const now = useMinuteNow();
  const { toast, show } = useStaffToast();

  const [view, setView] = useState<'list' | 'map'>('list');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [menuOrder, setMenuOrder] = useState<Order | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [cancelReason, setCancelReason] = useState('Admin tomonidan bekor qilindi');
  const [courierPick, setCourierPick] = useState('');
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [dispatching, setDispatching] = useState(false);
  const [couriers, setCouriers] = useState<LiveCourier[]>([]);

  useBackLayer(menuOrder !== null, () => {
    setMenuOrder(null);
    return true;
  });

  // Live couriers for the map
  useEffect(() => {
    if (view !== 'map') return;
    let off = false;
    const load = async () => {
      const r = await staffRequest<LiveCourier[]>('/api/couriers/live');
      if (!off && r.ok && Array.isArray(r.data)) setCouriers(r.data);
    };
    void load();
    const t = setInterval(load, 15_000);
    return () => {
      off = true;
      clearInterval(t);
    };
  }, [view]);

  const courierStaff = useMemo(() => staffAccounts.filter((s) => s.role === 'courier' && s.isActive !== false), [staffAccounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    // Phone digits only for a phone-like query: the digits inside an order ID would match other people's phones
    const qd = /^[\d\s()+-]+$/.test(q) ? digits(q) : '';
    const list = orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      if (o.id.toLowerCase().includes(q)) return true;
      if ((o.customerName || '').toLowerCase().includes(q)) return true;
      if ((o.address || '').toLowerCase().includes(q)) return true;
      // Phone: compare digits only, so "+998 90 123" finds "998901234567"
      return qd.length >= 3 && [o.phone, o.customerPhone].some((p) => digits(p).includes(qd));
    });
    const t = (o: Order) => o.createdAt ?? o.statusTimes?.received ?? 0;
    return [...list].sort((a, b) => Number(isLate(b, estMinutes, now)) - Number(isLate(a, estMinutes, now)) || t(b) - t(a));
  }, [orders, search, statusFilter, estMinutes, now]);

  useEffect(() => setShown(PAGE), [search, statusFilter]);

  const active = useMemo(() => orders.filter((o) => o.status !== 'completed' && o.status !== 'cancelled'), [orders]);
  const noCoords = active.filter((o) => o.lat == null || o.lng == null).length;
  const cooking = orders.filter((o) => o.status === 'cooking').length;
  const delivering = orders.filter((o) => o.status === 'delivering').length;
  const delayed = active.filter((o) => isLate(o, estMinutes, now)).length;

  const loading = orders.length === 0 && lastSyncAt === null && !ordersSyncError;
  const hardError = orders.length === 0 && !!ordersSyncError;

  const run = async (order: Order, fn: () => Promise<{ ok: boolean }>, okMsg: string): Promise<boolean> => {
    if (busy[order.id]) return false;
    setBusy((b) => ({ ...b, [order.id]: true }));
    try {
      const r = await fn();
      if (r.ok) show(okMsg);
      return r.ok;
    } finally {
      setBusy((b) => ({ ...b, [order.id]: false }));
    }
  };

  const advance = (o: Order) => {
    const next = nextStatus(o);
    if (next) void run(o, () => adminUpdateOrder(o.id, { status: next }), `#${o.id}: ${STATUS_UZ[next]}`);
  };

  const autoDispatch = async () => {
    if (dispatching) return;
    setDispatching(true);
    const r = await staffRequest<any>('/api/orders/auto-dispatch', { method: 'POST' });
    setDispatching(false);
    if (!r.ok) {
      show(r.error, 'error');
      return;
    }
    const n = Number(r.data?.dispatchedCount) || 0;
    show(n > 0 ? `${n} ta buyurtmaga kuryer biriktirildi` : "Biriktiriladigan buyurtma yoki bo'sh kuryer yo'q");
    refreshOrders();
  };

  const inputClass =
    'w-full min-h-[44px] rounded-xl bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 px-3 text-sm text-gray-900 dark:text-white focus:outline-hidden focus:border-brand-700';

  return (
    <div className="space-y-4">
      <StaffToast message={toast?.message ?? null} kind={toast?.kind} />
      {ordersSyncError && orders.length > 0 && <OfflineBanner lastSyncAt={lastSyncAt} />}

      {/* KPI: only here, on top of the orders section. Numbers are of the loaded orders. */}
      <section aria-label="Ko'rsatkichlar">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Kpi icon={<Activity className="w-4 h-4" aria-hidden="true" />} label="Yuklangan" value={orders.length} />
          <Kpi icon={<ChefHat className="w-4 h-4" aria-hidden="true" />} label="Oshxonada" value={cooking} />
          <Kpi icon={<Bike className="w-4 h-4" aria-hidden="true" />} label="Yo'lda" value={delivering} />
          <Kpi
            icon={<AlertCircle className="w-4 h-4" aria-hidden="true" />}
            label="Kechikkan"
            value={delayed}
            danger={delayed > 0}
          />
        </div>
        <p className="text-xs text-gray-600 dark:text-slate-400 mt-2">Yuklangan buyurtmalar bo'yicha</p>
      </section>

      <StaffCard className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Ko'rinish" className="flex p-1 rounded-xl bg-gray-100 dark:bg-slate-800">
            {(
              [
                { id: 'list', label: "Ro'yxat", Icon: ListFilter },
                { id: 'map', label: 'Xarita', Icon: MapIcon },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={view === id}
                onClick={() => setView(id)}
                className={`min-h-[44px] px-4 rounded-lg text-sm font-bold flex items-center gap-2 ${
                  view === id ? 'bg-brand-700 text-white' : 'text-gray-800 dark:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <StaffButton
            variant="secondary"
            loading={dispatching}
            icon={<Zap className="w-4 h-4" aria-hidden="true" />}
            onClick={autoDispatch}
            className="ml-auto"
          >
            Avto-taqsimlash
          </StaffButton>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="ord-status" className="block text-sm font-semibold mb-1">
              Holat
            </label>
            <select
              id="ord-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
              className={inputClass}
            >
              <option value="all">Barchasi ({orders.length})</option>
              {Object.entries(STATUS_UZ).map(([k, v]) => (
                <option key={k} value={k}>
                  {v} ({orders.filter((o) => o.status === k).length})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ord-search" className="block text-sm font-semibold mb-1">
              Qidirish
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-slate-400"
                aria-hidden="true"
              />
              <input
                id="ord-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ID, ism, telefon, manzil"
                className={`${inputClass} pl-9`}
              />
            </div>
          </div>
        </div>
      </StaffCard>

      <div className={`grid gap-4 items-start ${view === 'map' ? 'lg:grid-cols-12' : 'grid-cols-1'}`}>
        <div className={`space-y-3 min-w-0 ${view === 'map' ? 'lg:col-span-6 xl:col-span-7' : ''}`}>
          {loading && <LoadingState />}
          {hardError && <ErrorState message="Buyurtmalarni yuklab bo'lmadi" onRetry={refreshOrders} />}
          {!loading && !hardError && filtered.length === 0 && (
            <EmptyState title="Buyurtma topilmadi" text="Qidiruv yoki holat filtrini o'zgartiring" />
          )}
          {filtered.slice(0, shown).map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              estMinutes={estMinutes}
              now={now}
              busy={!!busy[order.id]}
              selected={order.id === selectedId}
              onSelect={() => setSelectedId(order.id)}
              onAdvance={() => advance(order)}
              onMore={() => setMenuOrder(order)}
            />
          ))}
          {filtered.length > shown && (
            <StaffButton variant="secondary" className="w-full" onClick={() => setShown((n) => n + PAGE)}>
              Yana ko'rsatish ({filtered.length - shown})
            </StaffButton>
          )}
        </div>

        {view === 'map' && (
          <div className="lg:col-span-6 xl:col-span-5 space-y-2 min-w-0">
            <div className="flex items-center justify-between gap-2 text-sm font-semibold">
              <span>Faol buyurtmalar: {active.length}</span>
              {noCoords > 0 && <span className="text-gray-600 dark:text-slate-400">Koordinatasiz: {noCoords} ta</span>}
            </div>
            <DispecherMap
              branches={branches}
              couriers={couriers}
              activeOrders={active}
              estimatedMinutes={estMinutes}
              selectedOrderId={selectedId}
              onSelectOrder={(id) => setSelectedId(id)}
            />
          </div>
        )}
      </div>

      {/* "Yana" sheet */}
      {menuOrder && (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setMenuOrder(null)}>
          <div
            role="dialog"
            aria-label={`#${menuOrder.id} amallari`}
            className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl border border-gray-200 dark:border-slate-800 p-3 space-y-1 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="px-3 py-2 text-base font-bold break-all">#{menuOrder.id}</p>
            {menuOrder.deliveryType !== 'pickup' && menuOrder.status !== 'completed' && menuOrder.status !== 'cancelled' && (
              <SheetItem
                label="Kuryer biriktirish"
                onClick={() => {
                  setCourierPick(menuOrder.courierId || '');
                  setDialog({ kind: 'courier', order: menuOrder });
                  setMenuOrder(null);
                }}
              />
            )}
            {prevStatus(menuOrder) && (
              <SheetItem
                label={`Orqaga: ${STATUS_UZ[prevStatus(menuOrder)!]}`}
                onClick={() => {
                  setDialog({ kind: 'back', order: menuOrder, to: prevStatus(menuOrder)! });
                  setMenuOrder(null);
                }}
              />
            )}
            {menuOrder.status === 'cancelled' && (
              <SheetItem
                label="Qayta faollashtirish"
                onClick={() => {
                  setDialog({ kind: 'reopen', order: menuOrder });
                  setMenuOrder(null);
                }}
              />
            )}
            {menuOrder.status !== 'cancelled' && menuOrder.status !== 'completed' && (
              <SheetItem
                label="Bekor qilish"
                danger
                onClick={() => {
                  setCancelReason('Admin tomonidan bekor qilindi');
                  setDialog({ kind: 'cancel', order: menuOrder });
                  setMenuOrder(null);
                }}
              />
            )}
            <SheetItem label="Yopish" onClick={() => setMenuOrder(null)} />
          </div>
        </div>
      )}

      <ConfirmDialog
        open={dialog?.kind === 'cancel'}
        title="Buyurtmani bekor qilish"
        message={dialog ? `#${dialog.order.id} bekor qilinadi. Mijozga xabar boradi.` : undefined}
        confirmLabel="Bekor qilish"
        cancelLabel="Ortga"
        danger
        onConfirm={() =>
          dialog
            ? run(dialog.order, () => cancelOrder(dialog.order.id, cancelReason.trim() || 'Admin tomonidan bekor qilindi', 'admin'), `#${dialog.order.id} bekor qilindi`)
            : false
        }
        onClose={() => setDialog(null)}
      >
        <div>
          <label htmlFor="ord-cancel-reason" className="block text-sm font-semibold mb-1">
            Sabab
          </label>
          <input id="ord-cancel-reason" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} className={inputClass} />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.kind === 'reopen'}
        title="Qayta faollashtirish"
        message={
          dialog
            ? `#${dialog.order.id} bekor qilingan. Promokod va ${loyalty ? 'J-Coin' : 'chegirma'} qayta hisoblanadi; imkoni bo'lmasa, buyurtma o'zgarmaydi.`
            : undefined
        }
        confirmLabel="Faollashtirish"
        cancelLabel="Ortga"
        onConfirm={() =>
          dialog
            ? run(dialog.order, () => adminUpdateOrder(dialog.order.id, { status: 'received', reopen: true }), `#${dialog.order.id} qayta faollashtirildi`)
            : false
        }
        onClose={() => setDialog(null)}
      />

      <ConfirmDialog
        open={dialog?.kind === 'back'}
        title="Orqaga qaytarish"
        message={dialog && dialog.kind === 'back' ? `#${dialog.order.id}: "${STATUS_UZ[dialog.to]}" holatiga qaytariladi.` : undefined}
        confirmLabel="Qaytarish"
        cancelLabel="Ortga"
        onConfirm={() =>
          dialog && dialog.kind === 'back'
            ? run(dialog.order, () => adminUpdateOrder(dialog.order.id, { status: dialog.to }), `#${dialog.order.id}: ${STATUS_UZ[dialog.to]}`)
            : false
        }
        onClose={() => setDialog(null)}
      />

      <ConfirmDialog
        open={dialog?.kind === 'courier'}
        title="Kuryer biriktirish"
        message={dialog ? `#${dialog.order.id}` : undefined}
        confirmLabel="Biriktirish"
        cancelLabel="Ortga"
        confirmDisabled={!courierPick}
        onConfirm={() =>
          dialog ? run(dialog.order, () => adminUpdateOrder(dialog.order.id, { courierId: courierPick }), 'Kuryer biriktirildi') : false
        }
        onClose={() => setDialog(null)}
      >
        <div>
          <label htmlFor="ord-courier" className="block text-sm font-semibold mb-1">
            Kuryer
          </label>
          <select id="ord-courier" value={courierPick} onChange={(e) => setCourierPick(e.target.value)} className={inputClass}>
            <option value="">Tanlang</option>
            {courierStaff.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {courierStaff.length === 0 && <p className="text-sm text-gray-600 dark:text-slate-400 mt-2">Faol kuryer yo'q</p>}
        </div>
      </ConfirmDialog>
    </div>
  );
};

const SheetItem: React.FC<{ label: string; onClick: () => void; danger?: boolean }> = ({ label, onClick, danger }) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full min-h-[48px] px-3 rounded-xl text-left text-base font-semibold hover:bg-gray-100 dark:hover:bg-slate-800 ${
      danger ? 'text-red-700 dark:text-red-400' : 'text-gray-900 dark:text-slate-100'
    }`}
  >
    {label}
  </button>
);

const Kpi: React.FC<{ icon: React.ReactNode; label: string; value: number; danger?: boolean }> = ({ icon, label, value, danger }) => (
  <StaffCard className={danger ? 'border-red-400 dark:border-red-800' : ''}>
    <p className={`text-sm flex items-center gap-2 ${danger ? 'text-red-700 dark:text-red-400' : 'text-gray-600 dark:text-slate-400'}`}>
      {icon}
      {label}
    </p>
    <p className="text-2xl font-bold mt-1">{value}</p>
  </StaffCard>
);

interface OrderCardProps {
  order: Order;
  estMinutes: number;
  now: number;
  busy: boolean;
  selected: boolean;
  onSelect: () => void;
  onAdvance: () => void;
  onMore: () => void;
}

const OrderCard: React.FC<OrderCardProps> = ({ order, estMinutes, now, busy, selected, onSelect, onAdvance, onMore }) => {
  const late = isLate(order, estMinutes, now);
  const next = nextStatus(order);
  const phone = order.customerPhone || order.phone;
  const since = order.createdAt ?? order.statusTimes?.received;
  const minutes = since && order.status !== 'completed' && order.status !== 'cancelled' ? Math.max(0, Math.floor((Date.now() - since) / 60_000)) : null;
  return (
    <StaffCard
      onClick={onSelect}
      className={`space-y-3 ${late ? 'border-red-500 border-2' : selected ? 'border-brand-700 border-2' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-base font-bold whitespace-nowrap">#{order.id}</span>
        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${STATUS_CLASS[order.status]}`}>{STATUS_UZ[order.status]}</span>
        {late && (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-700 text-white">Kechikmoqda</span>
        )}
        <span className="ml-auto text-sm text-gray-700 dark:text-slate-300 whitespace-nowrap">{orderTime(order)}</span>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="text-base font-bold">{money(order.total || 0)}</span>
        {minutes !== null && <span className="text-sm text-gray-600 dark:text-slate-400">{formatElapsed(minutes)}</span>}
      </div>
      <p className="text-sm break-words">
        <span className="font-semibold">{order.customerName || 'Mijoz'}</span>
        {phone ? `, ${phone}` : ''}
      </p>
      {order.status === 'cancelled' && (
        <p className="text-sm text-red-800 dark:text-red-300 break-words">
          Bekor qildi{order.cancelledBy ? ` (${order.cancelledBy})` : ''}: {order.cancelReason || "sabab ko'rsatilmagan"}
        </p>
      )}
      {order.courierName && <p className="text-sm text-gray-700 dark:text-slate-300 break-words">Kuryer: {order.courierName}</p>}
      {order.status === 'delivering' && order.courierTakenAt && (
        <p className={`text-sm ${now - order.courierTakenAt >= estMinutes * 60_000 ? 'font-semibold text-red-700 dark:text-red-400' : 'text-gray-700 dark:text-slate-300'}`}>
          Kuryer olganiga: {formatElapsed(Math.max(0, Math.floor((now - order.courierTakenAt) / 60_000)))}
        </p>
      )}
      {order.codeLocked && (
        <p className="text-sm font-semibold text-red-700 dark:text-red-400">
          Kod 5 marta noto'g'ri kiritildi. Mijozga qo'ng'iroq qilib, buyurtmani o'zingiz yakunlang.
        </p>
      )}
      {order.status === 'completed' && order.deliveryType !== 'pickup' && order.deliveryConfirmedBy && (
        <p className="text-sm text-gray-700 dark:text-slate-300">
          Topshirish: {order.deliveryConfirmedBy === 'code' ? 'mijoz kodi bilan' : 'admin kodsiz yakunlagan'}
        </p>
      )}
      {order.notReceivedAt && (
        <p className="text-sm font-bold text-red-700 dark:text-red-400">Mijoz: buyurtmani olmadim ({clockTime(order.notReceivedAt)})</p>
      )}
      {order.rating && (
        <div className="text-sm text-amber-800 dark:text-amber-300">
          <p className="font-semibold">
            Taom {order.rating.foodStars}/5{order.rating.courierStars ? `, Kuryer ${order.rating.courierStars}/5` : ''}
          </p>
          {order.rating.comment && <p className="break-words">{order.rating.comment}</p>}
        </div>
      )}
      <div className="flex gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
        {next && (
          <StaffButton loading={busy} onClick={onAdvance} className="flex-1">
            {MAIN_LABEL[next]}
          </StaffButton>
        )}
        <StaffButton
          variant="secondary"
          disabled={busy}
          onClick={onMore}
          aria-label={`#${order.id} boshqa amallar`}
          icon={<Ellipsis className="w-5 h-5" aria-hidden="true" />}
          className={next ? '' : 'flex-1'}
        >
          Yana
        </StaffButton>
      </div>
    </StaffCard>
  );
};
