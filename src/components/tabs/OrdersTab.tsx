import React, { useState } from 'react';
import { 
  Clock, 
  CheckCircle2, 
  MapPin, 
  ChefHat, 
  Bike, 
  RotateCcw, 
  AlertCircle,
  Phone,
  Radio,
  PackageCheck,
  X,
  Lock,
  Ban,
  Headphones,
  Star
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { OrderStatus, Order } from '../../types';
import { LiveTrackingMap } from '../common/LiveTrackingMap';
import { openTelegramLink, telegramUrl, telLink } from '../../utils/format';

const CUSTOMER_CANCEL_REASONS = [
  "Rejalarim o'zgardi",
  "Boshqa taom buyurtma bermoqchiman",
  "Yetkazish manzili noto'g'ri ko'rsatilgan",
  "Kutish vaqti uzoq bo'lib ketdi",
  "Adashib buyurtma berdim"
];

export const OrdersTab: React.FC = () => {
  const { orders, lang, addToCart, setActiveTab, branches, cancelOrder, rateOrder, appSettings } = useApp();
  const supportTelegramUrl = telegramUrl(appSettings.supportTelegram);
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');
  
  // Cancel Order Modal State
  const [cancellingOrder, setCancellingOrder] = useState<Order | null>(null);
  const [selectedReason, setSelectedReason] = useState<string>(CUSTOMER_CANCEL_REASONS[0]);
  const [customReason, setCustomReason] = useState<string>('');
  const [lockedNoticeOrder, setLockedNoticeOrder] = useState<string | null>(null);

  // Rate Completed Order Modal State (UberEatsClone CompletedOrderView)
  const [ratingOrder, setRatingOrder] = useState<Order | null>(null);
  const [ratingStars, setRatingStars] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState<string>('');

  const getStatusInfo = (status: OrderStatus) => {
    switch (status) {
      case 'received':
        return {
          labelUz: 'Qabul qilindi',
          labelRu: 'Принят',
          step: 1,
          color: 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800',
          descUz: 'Buyurtma qabul qilindi va oshxonaga uzatildi',
          descRu: 'Заказ принят и передан на кухню',
          icon: Clock,
        };
      case 'cooking':
        return {
          labelUz: 'Oshxonada pishirilmoqda',
          labelRu: 'Готовится на кухне',
          step: 2,
          color: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800',
          descUz: 'Oshpazlar taomingizni tayyorlamoqda. Tayyorlash boshlangach bekor qilib bo\'lmaydi.',
          descRu: 'Повара готовят ваш заказ. После начала готовки отменить заказ нельзя.',
          icon: ChefHat,
        };
      case 'ready':
        return {
          labelUz: 'Tayyor',
          labelRu: 'Готов',
          step: 3,
          color: 'text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 border-purple-200 dark:border-purple-800',
          descUz: 'Buyurtmangiz tayyor. Tez orada kuryerga topshiriladi (yoki filialdan olib ketishingiz mumkin).',
          descRu: 'Заказ готов. Скоро его передадут курьеру (или заберите его в филиале).',
          icon: PackageCheck,
        };
      case 'delivering':
        return {
          labelUz: 'Kuryer yo\'lda',
          labelRu: 'Курьер в пути',
          step: 4,
          color: 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800',
          descUz: 'Kuryer buyurtmani oldi va siz tomonga yo\'lda 🛵',
          descRu: 'Курьер забрал заказ и едет к вам 🛵',
          icon: Bike,
        };
      case 'completed':
        return {
          labelUz: 'Yetkazib berildi',
          labelRu: 'Доставлен',
          step: 5,
          color: 'text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/60 border-brand-200 dark:border-brand-800',
          descUz: 'Buyurtma topshirildi. Yoqimli ishtaha!',
          descRu: 'Заказ доставлен. Приятного аппетита!',
          icon: CheckCircle2,
        };
      default:
        return {
          labelUz: 'Bekor qilindi',
          labelRu: 'Отменен',
          step: 0,
          color: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800',
          descUz: 'Buyurtma bekor qilingan',
          descRu: 'Заказ отменён',
          icon: AlertCircle,
        };
    }
  };

  const handleReorder = (order: Order) => {
    (order.items || []).forEach((item: any) => {
      if (item.product) {
        addToCart(item.product, item.selectedSize, item.selectedAddons, item.quantity || 1);
      }
    });
    setActiveTab('cart');
  };

  const handleConfirmCancel = () => {
    if (!cancellingOrder) return;
    const finalReason = customReason.trim() ? customReason.trim() : selectedReason;
    const res = cancelOrder(cancellingOrder.id, finalReason, 'customer');
    if (!res.success) {
      alert(res.error || "Bekor qilib bo'lmadi");
    }
    setCancellingOrder(null);
    setCustomReason('');
  };

  // Filter orders
  const activeOrders = orders.filter(o => o.status !== 'completed' && o.status !== 'cancelled');
  const completedOrders = orders.filter(o => o.status === 'completed' || o.status === 'cancelled');

  const displayedOrders = filter === 'active' 
    ? activeOrders 
    : filter === 'completed' 
    ? completedOrders 
    : orders;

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
            : 'Перейдите в меню, чтобы оформить первый заказ'}
        </p>
        <button
          onClick={() => setActiveTab('menu')}
          className="mt-4 px-6 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-2xl text-xs font-bold shadow-md shadow-brand-700/20 active:scale-95 transition-all"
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
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
            filter === 'all'
              ? 'bg-white dark:bg-app-hover text-gray-900 dark:text-white shadow-xs font-black'
              : 'text-gray-500 dark:text-app-muted'
          }`}
        >
          {lang === 'uz' ? 'Barchasi' : 'Все'} ({orders.length})
        </button>
        <button
          onClick={() => setFilter('active')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
            filter === 'active'
              ? 'bg-white dark:bg-app-hover text-brand-700 dark:text-brand-400 shadow-xs font-black'
              : 'text-gray-500 dark:text-app-muted'
          }`}
        >
          {lang === 'uz' ? 'Faol' : 'Активные'} ({activeOrders.length})
        </button>
        <button
          onClick={() => setFilter('completed')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
            filter === 'completed'
              ? 'bg-white dark:bg-app-hover text-gray-900 dark:text-white shadow-xs font-black'
              : 'text-gray-500 dark:text-app-muted'
          }`}
        >
          {lang === 'uz' ? 'Tarix' : 'История'} ({completedOrders.length})
        </button>
      </div>

      {/* Orders List */}
      <div className="space-y-4">
        {displayedOrders.map((order) => {
          const statusInfo = getStatusInfo(order.status);
          const StatusIcon = statusInfo.icon;
          const isActive = order.status !== 'completed' && order.status !== 'cancelled';
          const isCancelled = order.status === 'cancelled';
          const canCustomerCancel = order.status === 'received';
          const branch = branches.find(b => b.id === order.branchId) || branches[0];

          return (
            <div
              key={order.id}
              className={`bg-white dark:bg-app-surface rounded-3xl p-4 border transition-all ${
                isActive 
                  ? 'border-brand-300 dark:border-brand-800 shadow-lg ring-2 ring-brand-500/10 dark:ring-brand-500/20' 
                  : isCancelled
                  ? 'border-red-200 dark:border-red-900/60 shadow-xs bg-red-50/20 dark:bg-red-950/20'
                  : 'border-gray-100 dark:border-app-border shadow-xs'
              }`}
            >
              {/* Order Header */}
              <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-app-border">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-sm text-gray-900 dark:text-white">#{order.id}</span>
                    <span className="text-xs text-gray-400">&bull; {order.date}</span>
                  </div>
                  <div className="flex items-center space-x-1 text-xs text-gray-600 dark:text-app-muted mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400 shrink-0" />
                    <span className="truncate max-w-[220px] font-semibold">{order.address}</span>
                  </div>
                </div>

                {/* Status Badge */}
                <div className={`px-2.5 py-1 rounded-full border text-xs font-bold flex items-center space-x-1 shrink-0 ${statusInfo.color}`}>
                  <StatusIcon className="w-3.5 h-3.5" />
                  <span>{lang === 'uz' ? statusInfo.labelUz : statusInfo.labelRu}</span>
                </div>
              </div>

              {/* Progress Stepper for Active Orders (5-stage) */}
              {isActive && (
                <div className="pt-3 pb-2 space-y-3">
                  <div className="relative px-2 pt-2 pb-1">
                    {/* Background Progress Rail */}
                    <div className="absolute left-6 right-6 top-5 h-1.5 bg-gray-100 dark:bg-app-raised rounded-full" />
                    
                    {/* Active Progress Line */}
                    <div 
                      className="absolute left-6 top-5 h-1.5 bg-brand-500 rounded-full transition-all duration-700" 
                      style={{ width: `calc(${((statusInfo.step - 1) / 4) * 100}% - 8px)` }}
                    />

                    {/* Stepper Dots (5 stages: Qabul, Oshxona, Topshirildi, Yo'lda, Yetkazildi) */}
                    <div className="relative z-10 flex items-center justify-between">
                      {[
                        { s: 1, label: lang === 'uz' ? 'Qabul' : 'Принят' },
                        { s: 2, label: lang === 'uz' ? 'Oshxona' : 'Кухня' },
                        { s: 3, label: lang === 'uz' ? 'Tayyor' : 'Готов' },
                        { s: 4, label: lang === 'uz' ? "Yo'lda" : 'В пути' },
                        { s: 5, label: lang === 'uz' ? 'Yetkazildi' : 'Доставлен' }
                      ].map(st => (
                        <div key={st.s} className="flex flex-col items-center">
                          <div className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-all ${
                            statusInfo.step >= st.s 
                              ? 'bg-brand-600 border-white dark:border-app-surface text-white shadow-md' 
                              : 'bg-white dark:bg-app-raised border-gray-200 dark:border-app-border text-gray-400'
                          }`}>
                            {statusInfo.step > st.s ? '✓' : st.s}
                          </div>
                          <span className={`text-[9px] sm:text-xs mt-1.5 font-bold ${
                            statusInfo.step >= st.s ? 'text-brand-700 dark:text-brand-400' : 'text-gray-400'
                          }`}>
                            {st.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Live Tracking Information Card (Yandex Eats & Uzum Tezkor radar) */}
                  <div className="p-3 bg-gradient-to-r from-brand-50 via-teal-50 to-indigo-50/50 dark:from-brand-950/40 dark:via-teal-950/40 dark:to-indigo-950/30 border border-brand-200 dark:border-brand-800/80 rounded-2xl space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-brand-950 dark:text-brand-200 flex items-center space-x-1.5">
                        <Radio className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400" />
                        <span>{lang === 'uz' ? 'Taxminiy vaqt:' : 'Ожидаемое время:'}</span>
                      </span>
                      <span className="text-xs font-bold text-brand-700 dark:text-brand-300 bg-white dark:bg-app-raised px-2.5 py-0.5 rounded-full border border-brand-200 dark:border-brand-800 shadow-2xs">
                        ⏱ {order.eta}
                      </span>
                    </div>

                    <p className="text-xs font-semibold text-gray-700 dark:text-app-muted leading-snug">
                      {lang === 'uz' ? statusInfo.descUz : statusInfo.descRu}
                    </p>

                    {/* Yandex Eats Style Scooter Animation Track */}
                    <div className="p-2.5 rounded-xl bg-white/80 dark:bg-app-surface/80 border border-brand-100 dark:border-app-border space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-gray-500 dark:text-app-muted">
                        <span className="truncate max-w-[140px]">🏢 {(lang === 'uz' ? branch?.nameUz : branch?.nameRu) || 'JanGO'}</span>
                        <span className="truncate max-w-[140px]">🏠 {order.address.split(',')[0]}</span>
                      </div>
                      <div className="relative h-2 bg-brand-100 dark:bg-app-raised rounded-full overflow-hidden">
                        <div 
                          className="absolute top-0 bottom-0 left-0 bg-gradient-to-r from-brand-500 to-green-500 rounded-full transition-all duration-700"
                          style={{ 
                            width: order.status === 'delivering' ? '75%' : 
                                   order.status === 'ready' ? '50%' : 
                                   order.status === 'cooking' ? '25%' : '10%' 
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-brand-700 dark:text-brand-400 flex items-center space-x-1">
                          <span className="">🛵</span>
                          <span>
                            {lang === 'uz'
                              ? (order.status === 'delivering' ? "Kuryer yo'lda" :
                                 order.status === 'ready' ? "Buyurtma tayyor" :
                                 order.status === 'cooking' ? "Tayyorlanmoqda" : "Qabul qilindi")
                              : (order.status === 'delivering' ? 'Курьер в пути' :
                                 order.status === 'ready' ? 'Заказ готов' :
                                 order.status === 'cooking' ? 'Готовится' : 'Принят')}
                          </span>
                        </span>
                        <span className="text-brand-700 dark:text-brand-400 font-extrabold">Tezkor</span>
                      </div>
                    </div>

                    {/* Live Interactive Leaflet Delivery Map */}
                    {(order.status === 'delivering' || order.status === 'ready') && (
                      <LiveTrackingMap
                        branch={branch}
                        customerAddress={order.address}
                        courierName={order.courierName}
                        orderStatus={order.status}
                      />
                    )}

                    {/* Courier Driver Info Card (UberEatsClone DriverInfoCnt) */}
                    {(order.status === 'ready' || order.status === 'delivering') && order.courierName && (
                      <div className="p-2.5 rounded-2xl bg-white dark:bg-app-surface border border-brand-200/70 dark:border-app-border flex items-center justify-between shadow-2xs">
                        <div className="flex items-center space-x-2.5">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#2680eb] to-indigo-600 text-white flex items-center justify-center font-bold text-sm shadow-xs">
                            {order.courierName[0]}
                          </div>
                          <div>
                            <p className="text-xs font-bold text-gray-900 dark:text-white">
                              {order.courierName}
                            </p>
                            <div className="text-xs font-bold text-[#2680eb]">
                              {lang === 'uz' ? 'Kuryeringiz' : 'Ваш курьер'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center space-x-1.5">
                          {order.courierPhone && (
                            <a
                              href={telLink(order.courierPhone)}
                              className="w-8 h-8 rounded-full bg-brand-500 text-white flex items-center justify-center shadow-xs"
                              title={lang === 'uz' ? "Qo'ng'iroq qilish" : 'Позвонить'}
                            >
                              <Phone className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Direct Contact Buttons (Restaurant, Courier, Support Chat) */}
                    <div className={`grid ${order.courierPhone ? 'grid-cols-3' : 'grid-cols-2'} gap-1.5 pt-1`}>
                      <a
                        href={telLink(branch?.phone || appSettings.supportPhone)}
                        className="py-2 px-1 rounded-xl bg-white dark:bg-app-raised border border-brand-200 dark:border-brand-800 text-brand-800 dark:text-brand-300 text-xs font-bold flex items-center justify-center space-x-1 hover:bg-brand-50 transition-colors shadow-2xs truncate"
                      >
                        <Phone className="w-3 h-3 text-brand-700 dark:text-brand-400 shrink-0" />
                        <span className="truncate">{lang === 'uz' ? 'Filial' : 'Филиал'}</span>
                      </a>

                      {order.courierPhone && (
                        <a
                          href={telLink(order.courierPhone)}
                          className="py-2 px-1 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center justify-center space-x-1 transition-all shadow-xs active:scale-95 truncate"
                        >
                          <Bike className="w-3 h-3 shrink-0" />
                          <span className="truncate">{lang === 'uz' ? 'Kuryer' : 'Курьер'}</span>
                        </a>
                      )}

                      <a
                        href={supportTelegramUrl}
                        onClick={(e) => { e.preventDefault(); openTelegramLink(supportTelegramUrl); }}
                        target="_blank"
                        rel="noreferrer"
                        className="py-2 px-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center space-x-1 hover:bg-indigo-100 transition-colors shadow-2xs truncate"
                      >
                        <Headphones className="w-3 h-3 text-indigo-600 shrink-0" />
                        <span className="truncate">{lang === 'uz' ? 'Yordam' : 'Помощь'}</span>
                      </a>
                    </div>
                  </div>
                </div>
              )}

              {/* Cancellation Detail Banner (if cancelled) */}
              {isCancelled && (
                <div className="my-2.5 p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 space-y-1.5">
                  <div className="flex items-center space-x-2">
                    <Ban className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                    <span className="text-xs font-bold text-red-800 dark:text-red-300">
                      Buyurtma bekor qilingan
                    </span>
                    <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
                      {order.cancelledBy === 'customer' ? 'Mijoz' :
                       order.cancelledBy === 'restaurant' ? 'Oshxona' :
                       order.cancelledBy === 'courier' ? 'Kuryer' : 'Admin'}
                    </span>
                  </div>
                  {order.cancelReason && (
                    <p className="text-xs text-gray-700 dark:text-app-muted pl-6">
                      Bekor qilish sababi: <span className="font-bold text-gray-900 dark:text-white">"{order.cancelReason}"</span>
                    </p>
                  )}
                </div>
              )}

              {/* Customer Note if present */}
              {order.note && (
                <div className="my-2 p-2 rounded-xl bg-gray-50 dark:bg-app-raised/80 border border-gray-200 dark:border-app-border text-xs text-gray-700 dark:text-app-muted">
                  <span className="font-bold text-gray-900 dark:text-white">Buyurtma eslatmasi: </span>
                  <span>{order.note}</span>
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
              <div className="pt-3 border-t border-gray-100 dark:border-app-border flex items-center justify-between">
                <div>
                  <div className="flex items-center space-x-1.5">
                    <span className="text-xs text-gray-500 dark:text-app-muted">{lang === 'uz' ? 'Jami:' : 'Итого:'} </span>
                    <span className="font-bold text-sm text-brand-700 dark:text-brand-400">
                      {(order.total || 0).toLocaleString('ru-RU')} so'm
                    </span>
                  </div>
                  <span className="text-xs text-gray-400 font-semibold uppercase">
                    To'lov: {String(order.paymentMethod || 'cash').toUpperCase()}
                  </span>
                </div>

                <div className="flex items-center space-x-2">
                  {/* Cancellation Button Logic */}
                  {isActive && canCustomerCancel && (
                    <button
                      onClick={() => setCancellingOrder(order)}
                      className="px-3 py-1.5 rounded-xl border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-bold transition-all active:scale-95 flex items-center space-x-1"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>{lang === 'uz' ? 'Bekor qilish' : 'Отменить'}</span>
                    </button>
                  )}

                  {/* Locked indicator when kitchen already started cooking */}
                  {isActive && !canCustomerCancel && (
                    <button
                      onClick={() => setLockedNoticeOrder(lockedNoticeOrder === order.id ? null : order.id)}
                      className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center space-x-1 transition-all"
                      title="Oshxona tayyorlashni boshlagan, bekor qilib bo'lmaydi"
                    >
                      <Lock className="w-3.5 h-3.5 text-amber-600" />
                      <span>{lang === 'uz' ? "Bekor qilib bo'lmaydi" : 'Отмена недоступна'}</span>
                    </button>
                  )}

                  {order.status === 'completed' && (
                    order.customerRating ? (
                      <span className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center space-x-1">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-700 dark:text-amber-400" />
                        <span>{order.customerRating}/5</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setRatingOrder(order);
                          setRatingStars(5);
                          setRatingComment('');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 hover:bg-amber-500 hover:text-white text-amber-700 dark:text-amber-300 transition-all text-xs font-bold flex items-center space-x-1 active:scale-95"
                      >
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-700 dark:text-amber-400" />
                        <span>{lang === 'uz' ? 'Baholash' : 'Оценить'}</span>
                      </button>
                    )
                  )}

                  <button
                    onClick={() => handleReorder(order)}
                    className="px-3.5 py-1.5 rounded-xl bg-gray-100 dark:bg-app-raised hover:bg-brand-600 hover:text-white dark:hover:bg-brand-600 dark:hover:text-white transition-all text-xs font-bold text-gray-800 dark:text-app-text flex items-center space-x-1.5 active:scale-95 shadow-2xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{lang === 'uz' ? 'Qayta' : 'Повторить'}</span>
                  </button>
                </div>
              </div>

              {/* Explanatory alert when user clicks the locked button */}
              {lockedNoticeOrder === order.id && (
                <div className="mt-2.5 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start space-x-2 animate-fadeIn">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="leading-snug">
                    <p className="font-extrabold">Oshxona taomni tayyorlashni boshlagan!</p>
                    <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                      Mahsulotlar sarflangani va taom pishirilayotgani sababli mijoz tomonidan buyurtmani bekor qilib bo'lmaydi. Savollar bo'lsa restoran bilan bog'laning.
                    </p>
                  </div>
                </div>
              )}

            </div>
          );
        })}
      </div>

      {/* CUSTOMER CANCEL ORDER MODAL */}
      {cancellingOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-app-surface rounded-3xl max-w-sm w-full p-5 border border-gray-100 dark:border-app-border shadow-2xl space-y-4 animate-scaleUp text-gray-900 dark:text-white">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-app-border">
              <div className="flex items-center space-x-2 text-red-600 dark:text-red-400">
                <Ban className="w-5 h-5" />
                <h3 className="font-black text-base text-gray-900 dark:text-white">{lang === 'uz' ? 'Buyurtmani bekor qilish' : 'Отмена заказа'}</h3>
              </div>
              <button
                onClick={() => setCancellingOrder(null)}
                className="p-1 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-app-raised"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-gray-600 dark:text-app-muted">
              #{cancellingOrder.id} raqamli buyurtmani bekor qilish sababini tanlang:
            </p>

            {/* Reasons Presets */}
            <div className="space-y-2">
              {CUSTOMER_CANCEL_REASONS.map((reason) => (
                <label
                  key={reason}
                  className={`flex items-center space-x-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition-all ${
                    selectedReason === reason
                      ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/30 font-bold text-brand-900 dark:text-brand-200'
                      : 'border-gray-200 dark:border-app-border hover:bg-gray-50 dark:hover:bg-app-raised/50 text-gray-700 dark:text-app-muted'
                  }`}
                >
                  <input
                    type="radio"
                    name="cancel_reason"
                    value={reason}
                    checked={selectedReason === reason}
                    onChange={() => setSelectedReason(reason)}
                    className="w-4 h-4 text-brand-700 dark:text-brand-400 focus:ring-brand-500"
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>

            {/* Custom Reason */}
            <div>
              <label className="block text-xs font-bold text-gray-500 dark:text-app-muted mb-1">
                Boshqa sabab (ixtiyoriy):
              </label>
              <textarea
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="Sababni batafsil yozing..."
                rows={2}
                className="w-full text-xs p-2.5 rounded-xl border border-gray-200 dark:border-app-border bg-gray-50 dark:bg-app-raised text-gray-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-brand-500"
              />
            </div>

            {/* Modal Buttons */}
            <div className="flex space-x-2 pt-2">
              <button
                onClick={() => setCancellingOrder(null)}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-app-border text-gray-700 dark:text-app-muted font-bold text-xs hover:bg-gray-100 dark:hover:bg-app-raised transition-colors"
              >
                Ortga qaytish
              </button>
              <button
                onClick={handleConfirmCancel}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-colors shadow-md shadow-red-600/20 active:scale-95"
              >
                Bekor qilishni tasdiqlash
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ORDER RATING MODAL (UberEatsClone CompletedOrderView Rate) */}
      {ratingOrder && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-app-surface rounded-3xl max-w-sm w-full p-5 border border-gray-100 dark:border-app-border shadow-2xl space-y-4 text-gray-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-app-border pb-2.5">
              <div className="flex items-center space-x-2">
                <Star className="w-5 h-5 text-amber-700 dark:text-amber-400 fill-amber-400" />
                <h3 className="font-bold text-sm">
                  {lang === 'uz' ? 'Buyurtmani baholang' : 'Оцените заказ'} (#{ratingOrder.id})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRatingOrder(null)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-center space-x-2 py-2">
              {[1, 2, 3, 4, 5].map(star => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRatingStars(star)}
                  className="p-1.5 active:scale-125 transition-transform"
                >
                  <Star className={`w-8 h-8 ${star <= ratingStars ? 'text-amber-700 dark:text-amber-400 fill-amber-400' : 'text-gray-300 dark:text-gray-500'}`} />
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              placeholder={lang === 'uz' ? "Taom va kuryer xizmati haqida fikringiz (ixtiyoriy)..." : 'Ваш отзыв о заказе...'}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-gray-50 dark:bg-app-bg border border-gray-200 dark:border-app-border text-xs font-semibold focus:outline-hidden focus:border-brand-500"
            />

            <div className="flex space-x-2">
              <button
                type="button"
                onClick={() => setRatingOrder(null)}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-app-border text-xs font-bold"
              >
                {lang === 'uz' ? 'Bekor qilish' : 'Отмена'}
              </button>
              <button
                type="button"
                onClick={() => {
                  rateOrder(ratingOrder.id, ratingStars, ratingComment);
                  setRatingOrder(null);
                }}
                className="flex-1 py-2.5 rounded-xl bg-brand-500 hover:bg-[#6ab835] text-white text-xs font-bold shadow-md"
              >
                {lang === 'uz' ? 'Yuborish' : 'Отправить'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
