import React, { useEffect, useRef, useState } from 'react';
import { 
  CheckCircle2, 
  MapPin, 
  RotateCcw, 
  AlertCircle,
  Ban,
  ChevronRight,
  X,
  Star,
  Trash2
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useLoyaltyEnabled } from '../../hooks/useLoyalty';
import { visibleNote } from '../../utils/loyalty';
import { Order } from '../../types';
import { useBackLayer } from '../../hooks/useBackStack';
import { isActiveOrder } from '../../utils/orderRules';
import { ActiveOrderCard } from '../orders/ActiveOrderCard';
import { ClearHistoryDialog } from '../orders/ClearHistoryDialog';
import { getStaffToken } from '../../utils/apiAuth';
import { getOrderStatusView, paymentLabel } from '../../utils/orderStatusView';

const canAddCourierStars = (o: Order) => Boolean(o.canRateCourier) && !o.rating?.courierStars;

const StarRow: React.FC<{ label: string; value: number; disabled: boolean; onChange: (star: number) => void }> = ({
  label,
  value,
  disabled,
  onChange,
}) => (
  <div role="group" aria-label={label}>
    <p className="text-xs font-bold text-center">{label}</p>
    <div className="flex items-center">
      {[1, 2, 3, 4, 5].map(star => (
        <button
          key={star}
          type="button"
          disabled={disabled}
          onClick={() => onChange(star)}
          aria-label={`${label}: ${star}/5`}
          aria-pressed={value === star}
          className="flex-1 min-w-0 min-h-11 p-1 flex items-center justify-center active:scale-125 transition-transform disabled:opacity-50"
        >
          <Star className={`w-full max-w-8 h-auto aspect-square ${star <= value ? 'text-amber-700 dark:text-amber-400 fill-amber-400' : 'text-gray-300 dark:text-gray-500'}`} />
        </button>
      ))}
    </div>
  </div>
);

/** "26.12, 10:53" from the server's created time; falls back to the stored text. */
function formatOrderDate(order: Order): string {
  if (!order.createdAt) return order.date;
  const d = new Date(order.createdAt);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getDate())}.${two(d.getMonth() + 1)}, ${two(d.getHours())}:${two(d.getMinutes())}`;
}

export const OrdersTab: React.FC = () => {
  const { orders, products, lang, addToCart, setActiveTab, rateOrder, openOrderStatus } = useApp();
  const loyalty = useLoyaltyEnabled();
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [clearOpen, setClearOpen] = useState(false);

  // Rate Completed Order Modal State (UberEatsClone CompletedOrderView)
  const [ratingOrderId, setRatingOrderId] = useState<string | null>(null);
  const [foodStars, setFoodStars] = useState(0);
  const [courierStars, setCourierStars] = useState(0);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingBusy, setRatingBusy] = useState(false);
  const ratingBusyRef = useRef(false);
  const [ratingError, setRatingError] = useState('');
  // Set only after the server answered
  const [ratingResult, setRatingResult] = useState<{ alreadyRated: boolean } | null>(null);

  const ratingOrder = orders.find(o => o.id === ratingOrderId);
  const needsFood = !ratingOrder?.rating;
  const needsCourier = ratingOrder ? canAddCourierStars(ratingOrder) : false;
  const showSaved = Boolean(ratingOrder?.rating) && (ratingResult !== null || !needsCourier);
  const canSubmit = needsFood ? foodStars > 0 : courierStars > 0;

  const openRating = (id: string) => {
    setRatingOrderId(id);
    setFoodStars(0);
    setCourierStars(0);
    setRatingComment('');
    setRatingError('');
    setRatingResult(null);
  };

  /** Refuses while the request is in flight. */
  const closeRating = () => {
    if (ratingBusyRef.current) return false;
    setRatingOrderId(null);
    return true;
  };

  const submitRating = async () => {
    if (!ratingOrder || !canSubmit || ratingBusyRef.current) return;
    ratingBusyRef.current = true;
    setRatingBusy(true);
    setRatingError('');
    const res = await rateOrder(ratingOrder.id, {
      foodStars: needsFood ? foodStars : undefined,
      courierStars: needsCourier && courierStars > 0 ? courierStars : undefined,
      comment: ratingOrder.rating?.comment ? undefined : ratingComment.trim() || undefined,
    });
    ratingBusyRef.current = false;
    setRatingBusy(false);
    if (res.ok === false) setRatingError(res.error);
    else setRatingResult({ alreadyRated: Boolean(res.data?.alreadyRated) });
  };

  const handleReorder = (order: Order) => {
    (order.items || []).forEach((item: any) => {
      if (item.product) {
        // the order keeps no photo: take it from the current product
        const current = products.find(p => p.id === item.product.id);
        addToCart(current ? { ...item.product, image: current.image } : item.product, item.selectedSize, item.selectedAddons, item.quantity || 1);
      }
    });
    setActiveTab('cart');
  };

  useBackLayer(!!ratingOrder, closeRating);

  // Filter orders
  const activeOrders = orders.filter(isActiveOrder);
  const completedOrders = orders.filter(o => !isActiveOrder(o));

  const displayedOrders = filter === 'active' 
    ? activeOrders 
    : filter === 'completed' 
    ? completedOrders 
    : orders;

  // History emptied: close the dialog (else it reopens with the next finished order) and leave a blank Tarix tab
  const historyEmpty = completedOrders.length === 0;
  useEffect(() => {
    if (!historyEmpty) return;
    setClearOpen(false);
    setFilter(f => (f === 'completed' ? 'all' : f));
  }, [historyEmpty]);

  if (orders.length === 0) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center p-6 text-center bg-gray-50 dark:bg-app-bg text-gray-900 dark:text-app-text transition-colors">
        <div className="w-20 h-20 rounded-full bg-brand-50 dark:bg-brand-950/50 flex items-center justify-center text-brand-700 dark:text-brand-400 mb-3 text-3xl">
          🧾
        </div>
        <h3 className="font-black text-lg text-gray-800 dark:text-white">
          {lang === 'uz' ? 'Hozircha buyurtmalar yo\'q' : 'Пока нет заказов'}
        </h3>
        <p className="text-xs text-gray-500 dark:text-app-muted mt-1 max-w-xs">
          {lang === 'uz'
            ? 'Birinchi mazali buyurtmangizni berish uchun menyuga o\'ting'
            : 'Перейдите в меню, чтобы сделать первый заказ'}
        </p>
        <button
          onClick={() => setActiveTab('menu')}
          className="mt-4 min-h-11 px-6 bg-brand-700 hover:bg-brand-800 text-white rounded-2xl text-xs font-bold shadow-md shadow-brand-700/20 active:scale-95 transition-all"
        >
          {lang === 'uz' ? 'Menyuga o\'tish' : 'В меню'}
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 pb-28 space-y-4 bg-gray-50 dark:bg-app-bg text-gray-900 dark:text-app-text min-h-screen transition-colors">
      
      {/* Header & Live D1 DB Status Banner */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-black text-gray-900 dark:text-white">
            {lang === 'uz' ? 'Buyurtmalar' : 'Заказы'}
          </h2>
          <div className="flex items-center space-x-1.5 mt-0.5">
            <span className="w-2 h-2 rounded-full bg-brand-500" />
            <span className="text-xs font-bold text-brand-700 dark:text-brand-400">
              {lang === 'uz' ? 'Holat avtomatik yangilanadi' : 'Статус обновляется автоматически'}
            </span>
          </div>
        </div>

        {/* Orders Counter Chip */}
        <span className="px-3 py-1 rounded-full bg-white dark:bg-app-surface text-xs font-bold border border-gray-200 dark:border-app-border shadow-2xs">
          {orders.length}{lang === 'uz' ? ' ta' : ''}
        </span>
      </div>

      {/* Filter Tabs */}
      <div className="p-1 bg-gray-100 dark:bg-app-raised rounded-2xl flex space-x-1">
        <button
          onClick={() => setFilter('all')}
          className={`flex-1 min-h-11 rounded-xl text-xs font-bold transition-all ${
            filter === 'all'
              ? 'bg-white dark:bg-app-hover text-gray-900 dark:text-white shadow-xs font-black'
              : 'text-gray-500 dark:text-app-muted'
          }`}
        >
          {lang === 'uz' ? 'Barchasi' : 'Все'} ({orders.length})
        </button>
        <button
          onClick={() => setFilter('active')}
          className={`flex-1 min-h-11 rounded-xl text-xs font-bold transition-all ${
            filter === 'active'
              ? 'bg-white dark:bg-app-hover text-brand-700 dark:text-brand-400 shadow-xs font-black'
              : 'text-gray-500 dark:text-app-muted'
          }`}
        >
          {lang === 'uz' ? 'Faol' : 'Активные'} ({activeOrders.length})
        </button>
        <button
          onClick={() => setFilter('completed')}
          className={`flex-1 min-h-11 rounded-xl text-xs font-bold transition-all ${
            filter === 'completed'
              ? 'bg-white dark:bg-app-hover text-gray-900 dark:text-white shadow-xs font-black'
              : 'text-gray-500 dark:text-app-muted'
          }`}
        >
          {lang === 'uz' ? 'Tarix' : 'История'} ({completedOrders.length})
        </button>
      </div>

      {/* Clear history: never on a staff device, where the list holds other people's orders */}
      {filter !== 'active' && completedOrders.length > 0 && !getStaffToken() && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setClearOpen(true)}
            className="min-h-11 px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold text-gray-600 dark:text-app-muted hover:bg-gray-100 dark:hover:bg-app-raised"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{lang === 'uz' ? 'Tarixni tozalash' : 'Очистить историю'}</span>
          </button>
        </div>
      )}

      {/* Orders List */}
      <div className="space-y-4">
        {displayedOrders.map((order) => {
          // In-progress orders: one card, the full status lives on its own page
          if (isActiveOrder(order)) {
            return <ActiveOrderCard key={order.id} order={order} onOpen={openOrderStatus} />;
          }

          const view = getOrderStatusView(order, lang);
          const isCancelled = order.status === 'cancelled';
          const StatusIcon = isCancelled ? AlertCircle : CheckCircle2;

          return (
            <div
              key={order.id}
              className={`bg-white dark:bg-app-surface rounded-3xl p-4 border transition-all ${
                isCancelled
                  ? 'border-red-200 dark:border-red-900/60 shadow-xs bg-red-50/20 dark:bg-red-950/20'
                  : 'border-gray-100 dark:border-app-border shadow-xs'
              }`}
            >
              {/* Order Header: opens the status page */}
              <button
                type="button"
                onClick={() => openOrderStatus(order.id)}
                className="w-full min-h-11 flex items-center justify-between gap-2 pb-3 border-b border-gray-100 dark:border-app-border text-left"
              >
                <div className="min-w-0">
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-sm text-gray-900 dark:text-white truncate">#{order.id}</span>
                    <span className="text-xs text-gray-500 dark:text-app-muted shrink-0">&bull; {formatOrderDate(order)}</span>
                  </div>
                  <div className="flex items-center space-x-1 text-xs text-gray-600 dark:text-app-muted mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400 shrink-0" />
                    <span className="truncate font-semibold">{order.address}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <div className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center space-x-1 ${
                    isCancelled
                      ? 'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300'
                      : 'bg-brand-50 dark:bg-brand-950/60 text-brand-800 dark:text-brand-300'
                  }`}>
                    <StatusIcon className="w-3.5 h-3.5" />
                    <span>{view.label}</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-400 dark:text-app-muted" aria-hidden="true" />
                </div>
              </button>

              {/* Cancellation Detail Banner (if cancelled) */}
              {isCancelled && (
                <div className="my-2.5 p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 space-y-1.5">
                  <div className="flex items-center space-x-2">
                    <Ban className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                    <span className="text-xs font-bold text-red-800 dark:text-red-300">
                      {lang === 'uz' ? 'Buyurtma bekor qilingan' : 'Заказ отменён'}
                    </span>
                    <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
                      {order.cancelledBy === 'customer' ? (lang === 'uz' ? 'Mijoz' : 'Клиент') :
                       order.cancelledBy === 'restaurant' ? (lang === 'uz' ? 'Oshxona' : 'Кухня') :
                       order.cancelledBy === 'courier' ? (lang === 'uz' ? 'Kuryer' : 'Курьер') : 'Admin'}
                    </span>
                  </div>
                  {order.cancelReason && (
                    <p className="text-xs text-gray-700 dark:text-app-muted pl-6">
                      {lang === 'uz' ? 'Bekor qilish sababi:' : 'Причина:'} <span className="font-bold text-gray-900 dark:text-white">"{order.cancelReason}"</span>
                    </p>
                  )}
                </div>
              )}

              {/* Customer Note if present */}
              {visibleNote(order.note, loyalty) && (
                <div className="my-2 p-2 rounded-xl bg-gray-50 dark:bg-app-raised/80 border border-gray-200 dark:border-app-border text-xs text-gray-700 dark:text-app-muted">
                  <span className="font-bold text-gray-900 dark:text-white">{lang === 'uz' ? 'Buyurtma eslatmasi: ' : 'Примечание: '}</span>
                  <span>{visibleNote(order.note, loyalty)}</span>
                </div>
              )}

              {/* Items List */}
              <div className="space-y-1.5 pt-2 border-t border-gray-100 dark:border-app-border">
                {(order.items || []).map((item: any, idx: number) => {
                  const qty = item.quantity || 1;
                  const itemTitle = item.product
                    ? (lang === 'uz' ? (item.product.titleUz || item.product.title) : (item.product.titleRu || item.product.title))
                    : (item.title || item.name || 'Taom');
                  const itemPrice = typeof item.totalItemPrice === 'number'
                    ? item.totalItemPrice
                    : (item.product?.price ?? item.price ?? 0) * qty;

                  return (
                    <div key={idx} className="flex items-center justify-between text-xs">
                      <span className="text-gray-700 dark:text-app-muted font-medium">
                        {qty}x {itemTitle}
                      </span>
                      <span className="font-bold text-gray-900 dark:text-white">
                        {itemPrice.toLocaleString('ru-RU')} so'm
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Total & Action Buttons */}
              <div className="pt-3 border-t border-gray-100 dark:border-app-border flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center space-x-1.5">
                    <span className="text-xs text-gray-500 dark:text-app-muted">{lang === 'uz' ? 'Jami:' : 'Итого:'} </span>
                    <span className="font-bold text-sm text-brand-700 dark:text-brand-400">
                      {(order.total || 0).toLocaleString('ru-RU')} so'm
                    </span>
                  </div>
                  <span className="text-xs text-gray-500 dark:text-app-muted font-semibold">
                    {lang === 'uz' ? "To'lov" : 'Оплата'}: {paymentLabel(order.paymentMethod, lang)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
                  {order.status === 'completed' && order.rating && (
                    <span className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center space-x-1">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-700 dark:text-amber-400" />
                      <span>{order.rating.foodStars}/5</span>
                    </span>
                  )}
                  {order.status === 'completed' && (!order.rating || canAddCourierStars(order)) && (
                    <button
                      type="button"
                      onClick={() => openRating(order.id)}
                      className="min-h-11 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 hover:bg-amber-500 hover:text-white text-amber-700 dark:text-amber-300 transition-all text-xs font-bold flex items-center space-x-1 active:scale-95"
                    >
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-700 dark:text-amber-400" />
                      <span>
                        {order.rating
                          ? lang === 'uz' ? 'Kuryerni baholash' : 'Оценить курьера'
                          : lang === 'uz' ? 'Baholash' : 'Оценить'}
                      </span>
                    </button>
                  )}

                  <button
                    onClick={() => handleReorder(order)}
                    className="min-h-11 px-3.5 rounded-xl bg-gray-100 dark:bg-app-raised hover:bg-brand-700 hover:text-white dark:hover:bg-brand-700 dark:hover:text-white transition-all text-xs font-bold text-gray-800 dark:text-app-text flex items-center space-x-1.5 active:scale-95 shadow-2xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{lang === 'uz' ? 'Qayta' : 'Повторить'}</span>
                  </button>
                </div>
              </div>

            </div>
          );
        })}
      </div>

      <ClearHistoryDialog open={clearOpen} onClose={() => setClearOpen(false)} />

      {/* ORDER RATING MODAL (UberEatsClone CompletedOrderView Rate) */}
      {ratingOrder && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'uz' ? 'Buyurtmani baholang' : 'Оцените заказ'}
            className="bg-white dark:bg-app-surface rounded-3xl max-w-sm w-full max-h-[90dvh] overflow-y-auto p-5 border border-gray-100 dark:border-app-border shadow-2xl space-y-4 text-gray-900 dark:text-white"
          >
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-app-border pb-2.5">
              <div className="flex items-center space-x-2 min-w-0">
                <Star className="w-5 h-5 shrink-0 text-amber-700 dark:text-amber-400 fill-amber-400" />
                <h3 className="font-bold text-sm min-w-0 break-words">
                  {lang === 'uz' ? 'Buyurtmani baholang' : 'Оцените заказ'} (#{ratingOrder.id})
                </h3>
              </div>
              <button
                type="button"
                onClick={closeRating}
                disabled={ratingBusy}
                aria-label={lang === 'uz' ? 'Yopish' : 'Закрыть'}
                className="min-h-11 min-w-11 -mr-2 shrink-0 rounded-full flex items-center justify-center hover:bg-gray-100 dark:hover:bg-app-raised disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {showSaved && ratingOrder.rating ? (
              <>
                <div role="status" className="space-y-1.5 text-center">
                  <p className="text-sm font-bold">
                    {ratingResult && !ratingResult.alreadyRated
                      ? lang === 'uz' ? 'Rahmat! Bahoyingiz saqlandi' : 'Спасибо! Ваша оценка сохранена'
                      : lang === 'uz' ? 'Bahoyingiz avval saqlangan' : 'Ваша оценка уже сохранена'}
                  </p>
                  <p className="text-sm">
                    {lang === 'uz' ? 'Taom' : 'Блюда'}: {ratingOrder.rating.foodStars}/5
                  </p>
                  {ratingOrder.rating.courierStars && (
                    <p className="text-sm">
                      {lang === 'uz' ? 'Kuryer' : 'Курьер'}: {ratingOrder.rating.courierStars}/5
                    </p>
                  )}
                  {ratingOrder.rating.comment && (
                    <p className="text-xs text-gray-600 dark:text-app-muted break-words">{ratingOrder.rating.comment}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={closeRating}
                  className="w-full min-h-11 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-bold shadow-md"
                >
                  {lang === 'uz' ? 'Yopish' : 'Закрыть'}
                </button>
              </>
            ) : (
              <>
                {needsFood && (
                  <StarRow label={lang === 'uz' ? 'Taom' : 'Блюда'} value={foodStars} disabled={ratingBusy} onChange={setFoodStars} />
                )}
                {needsCourier && (
                  <StarRow label={lang === 'uz' ? 'Kuryer' : 'Курьер'} value={courierStars} disabled={ratingBusy} onChange={setCourierStars} />
                )}

                {!ratingOrder.rating?.comment && (
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={ratingComment}
                    disabled={ratingBusy}
                    onChange={(e) => setRatingComment(e.target.value)}
                    aria-label={lang === 'uz' ? 'Fikringiz (ixtiyoriy)' : 'Ваш отзыв (необязательно)'}
                    placeholder={lang === 'uz' ? 'Fikringiz (ixtiyoriy)' : 'Ваш отзыв (необязательно)'}
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-gray-50 dark:bg-app-bg border border-gray-200 dark:border-app-border text-xs font-semibold focus:outline-hidden focus:border-brand-500 disabled:opacity-50"
                  />
                )}

                {ratingError && (
                  <p role="alert" className="text-xs font-bold text-red-700 dark:text-red-400 break-words">{ratingError}</p>
                )}

                <div className="flex space-x-2">
                  <button
                    type="button"
                    onClick={closeRating}
                    disabled={ratingBusy}
                    className="flex-1 min-h-11 rounded-xl border border-gray-200 dark:border-app-border text-xs font-bold disabled:opacity-50"
                  >
                    {lang === 'uz' ? 'Bekor qilish' : 'Отмена'}
                  </button>
                  <button
                    type="button"
                    onClick={submitRating}
                    disabled={ratingBusy || !canSubmit}
                    aria-busy={ratingBusy || undefined}
                    className="flex-1 min-h-11 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-bold shadow-md disabled:opacity-50"
                  >
                    {ratingBusy
                      ? lang === 'uz' ? 'Yuborilmoqda...' : 'Отправка...'
                      : lang === 'uz' ? 'Yuborish' : 'Отправить'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

    </div>
  );
};
