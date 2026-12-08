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
  Star,
  MessageCircle
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { OrderStatus, Order } from '../../types';
import { LiveTrackingMap } from '../common/LiveTrackingMap';

const CUSTOMER_CANCEL_REASONS = [
  "Rejalarim o'zgardi",
  "Boshqa taom buyurtma bermoqchiman",
  "Yetkazish manzili noto'g'ri ko'rsatilgan",
  "Kutish vaqti uzoq bo'lib ketdi",
  "Adashib buyurtma berdim"
];

export const OrdersTab: React.FC = () => {
  const { orders, lang, addToCart, setActiveTab, branches, cancelOrder, rateOrder } = useApp();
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
          descUz: 'Buyurtma tizim tomonidan qabul qilindi va oshxonaga uzatildi',
          icon: Clock,
        };
      case 'cooking':
        return {
          labelUz: 'Oshxonada pishirilmoqda',
          labelRu: 'Готовится на кухне',
          step: 2,
          color: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800',
          descUz: 'Oshpazlar taomingizni mehr bilan tayyorlamoqda. Pishirish boshlangach bekor qilib bo\'lmaydi!',
          icon: ChefHat,
        };
      case 'ready':
        return {
          labelUz: 'Kuryerga topshirildi',
          labelRu: 'Передан курьеру',
          step: 3,
          color: 'text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 border-purple-200 dark:border-purple-800',
          descUz: 'Oshxona taomni to\'liq tayyorladi va yetkazish uchun kuryerga topshirdi',
          icon: PackageCheck,
        };
      case 'delivering':
        return {
          labelUz: 'Kuryer yo\'lda',
          labelRu: 'Курьер в пути',
          step: 4,
          color: 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800',
          descUz: 'Kuryer buyurtmani oldi va siz tomonga harakatlanmoqda 🛵',
          icon: Bike,
        };
      case 'completed':
        return {
          labelUz: 'Yetkazib berildi',
          labelRu: 'Доставлен',
          step: 5,
          color: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800',
          descUz: 'Buyurtma muvaffaqiyatli topshirildi. Yoqimli ishtaha!',
          icon: CheckCircle2,
        };
      default:
        return {
          labelUz: 'Bekor qilindi',
          labelRu: 'Отменен',
          step: 0,
          color: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800',
          descUz: 'Buyurtma bekor qilingan',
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
      <div className="min-h-[75vh] flex flex-col items-center justify-center p-6 text-center bg-gray-50 dark:bg-slate-950 text-gray-900 dark:text-slate-100 transition-colors">
        <div className="w-20 h-20 rounded-full bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-3 text-3xl">
          🧾
        </div>
        <h3 className="font-black text-lg text-gray-800 dark:text-white">
          {lang === 'uz' ? 'Hozircha buyurtmalar yo\'q' : 'Пока нет заказов'}
        </h3>
        <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 max-w-xs">
          {lang === 'uz'
            ? 'Birinchi mazali buyurtmangizni berish uchun menyuga o\'ting'
            : 'Перейдите в меню, чтобы оформить первый заказ'}
        </p>
        <button
          onClick={() => setActiveTab('menu')}
          className="mt-4 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-black shadow-md shadow-emerald-700/20 active:scale-95 transition-all"
        >
          {lang === 'uz' ? 'Menyuga o\'tish' : 'В меню'}
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 pb-28 space-y-4 bg-gray-50 dark:bg-slate-950 text-gray-900 dark:text-slate-100 min-h-screen transition-colors">
      
      {/* Header & Live D1 DB Status Banner */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-black text-gray-900 dark:text-white">
            {lang === 'uz' ? 'Buyurtmalar' : 'Заказы'}
          </h2>
          <div className="flex items-center space-x-1.5 mt-0.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
              Buvayda filiali &bull; Jonli integratsiya (Mijoz &bull; Oshxona &bull; Kuryer)
            </span>
          </div>
        </div>

        {/* Orders Counter Chip */}
        <span className="px-3 py-1 rounded-full bg-white dark:bg-slate-900 text-xs font-black border border-gray-200 dark:border-slate-800 shadow-2xs">
          {orders.length} ta
        </span>
      </div>

      {/* Filter Tabs */}
      <div className="p-1 bg-gray-100 dark:bg-slate-800 rounded-2xl flex space-x-1">
        <button
          onClick={() => setFilter('all')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
            filter === 'all'
              ? 'bg-white dark:bg-slate-700 text-gray-900 dark:text-white shadow-xs font-black'
              : 'text-gray-500 dark:text-slate-400'
          }`}
        >
          Barchasi ({orders.length})
        </button>
        <button
          onClick={() => setFilter('active')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
            filter === 'active'
              ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-400 shadow-xs font-black'
              : 'text-gray-500 dark:text-slate-400'
          }`}
        >
          Faol ({activeOrders.length})
        </button>
        <button
          onClick={() => setFilter('completed')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
            filter === 'completed'
              ? 'bg-white dark:bg-slate-700 text-gray-900 dark:text-white shadow-xs font-black'
              : 'text-gray-500 dark:text-slate-400'
          }`}
        >
          Tarix ({completedOrders.length})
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
              className={`bg-white dark:bg-slate-900 rounded-3xl p-4 border transition-all ${
                isActive 
                  ? 'border-emerald-300 dark:border-emerald-800 shadow-lg ring-2 ring-emerald-500/10 dark:ring-emerald-500/20' 
                  : isCancelled
                  ? 'border-red-200 dark:border-red-900/60 shadow-xs bg-red-50/20 dark:bg-red-950/20'
                  : 'border-gray-100 dark:border-slate-800 shadow-xs'
              }`}
            >
              {/* Order Header */}
              <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="font-black text-sm text-gray-900 dark:text-white">#{order.id}</span>
                    <span className="text-[11px] text-gray-400">&bull; {order.date}</span>
                  </div>
                  <div className="flex items-center space-x-1 text-xs text-gray-600 dark:text-slate-300 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate max-w-[220px] font-semibold">{order.address}</span>
                  </div>
                </div>

                {/* Status Badge */}
                <div className={`px-2.5 py-1 rounded-full border text-[11px] font-black flex items-center space-x-1 shrink-0 ${statusInfo.color}`}>
                  <StatusIcon className="w-3.5 h-3.5" />
                  <span>{lang === 'uz' ? statusInfo.labelUz : statusInfo.labelRu}</span>
                </div>
              </div>

              {/* Progress Stepper for Active Orders (5-stage) */}
              {isActive && (
                <div className="pt-3 pb-2 space-y-3">
                  <div className="relative px-2 pt-2 pb-1">
                    {/* Background Progress Rail */}
                    <div className="absolute left-6 right-6 top-5 h-1.5 bg-gray-100 dark:bg-slate-800 rounded-full" />
                    
                    {/* Active Progress Line */}
                    <div 
                      className="absolute left-6 top-5 h-1.5 bg-emerald-500 rounded-full transition-all duration-700" 
                      style={{ width: `calc(${((statusInfo.step - 1) / 4) * 100}% - 8px)` }}
                    />

                    {/* Stepper Dots (5 stages: Qabul, Oshxona, Topshirildi, Yo'lda, Yetkazildi) */}
                    <div className="relative z-10 flex items-center justify-between">
                      {[
                        { s: 1, label: 'Qabul' },
                        { s: 2, label: 'Oshxona' },
                        { s: 3, label: 'Topshirish' },
                        { s: 4, label: "Yo'lda" },
                        { s: 5, label: 'Yetkazildi' }
                      ].map(st => (
                        <div key={st.s} className="flex flex-col items-center">
                          <div className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-[11px] font-black border-2 transition-all ${
                            statusInfo.step >= st.s 
                              ? 'bg-emerald-600 border-white dark:border-slate-900 text-white shadow-md' 
                              : 'bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-400'
                          }`}>
                            {statusInfo.step > st.s ? '✓' : st.s}
                          </div>
                          <span className={`text-[9px] sm:text-[10px] mt-1.5 font-bold ${
                            statusInfo.step >= st.s ? 'text-emerald-700 dark:text-emerald-400' : 'text-gray-400'
                          }`}>
                            {st.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Live Tracking Information Card (Yandex Eats & Uzum Tezkor radar) */}
                  <div className="p-3 bg-gradient-to-r from-emerald-50 via-teal-50 to-indigo-50/50 dark:from-emerald-950/40 dark:via-teal-950/40 dark:to-indigo-950/30 border border-emerald-200 dark:border-emerald-800/80 rounded-2xl space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-emerald-950 dark:text-emerald-200 flex items-center space-x-1.5">
                        <Radio className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
                        <span>Jonli Yetkazish Radari:</span>
                      </span>
                      <span className="text-[11px] font-black text-emerald-700 dark:text-emerald-300 bg-white dark:bg-slate-800 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800 shadow-2xs">
                        ⏱ {order.eta}
                      </span>
                    </div>

                    <p className="text-xs font-semibold text-gray-700 dark:text-slate-300 leading-snug">
                      {statusInfo.descUz}
                    </p>

                    {/* Yandex Eats Style Scooter Animation Track */}
                    <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-emerald-100 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-gray-500 dark:text-slate-400">
                        <span className="truncate max-w-[140px]">🏢 {branch?.nameUz || "Buvayda markaz"}</span>
                        <span className="truncate max-w-[140px]">🏠 {order.address.split(',')[0]}</span>
                      </div>
                      <div className="relative h-2 bg-emerald-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div 
                          className="absolute top-0 bottom-0 left-0 bg-gradient-to-r from-emerald-500 to-green-500 rounded-full transition-all duration-700"
                          style={{ 
                            width: order.status === 'delivering' ? '75%' : 
                                   order.status === 'ready' ? '50%' : 
                                   order.status === 'cooking' ? '25%' : '10%' 
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-bold">
                        <span className="text-emerald-700 dark:text-emerald-400 flex items-center space-x-1">
                          <span className="animate-bounce">🛵</span>
                          <span>
                            {order.status === 'delivering' ? "Kuryer yo'lda, manzilingizga yaqinlashmoqda..." : 
                             order.status === 'ready' ? "Buyurtma tayyor, kuryer olib chiqmoqda..." :
                             order.status === 'cooking' ? "Oshpazlar taomni pishirmoqda..." : "Buyurtma qabul qilindi"}
                          </span>
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">Tezkor</span>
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
                    {(order.status === 'ready' || order.status === 'delivering') && (
                      <div className="p-2.5 rounded-2xl bg-white dark:bg-[#242526] border border-emerald-200/70 dark:border-[#3A3B3C] flex items-center justify-between shadow-2xs">
                        <div className="flex items-center space-x-2.5">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#2680eb] to-indigo-600 text-white flex items-center justify-center font-black text-sm shadow-xs">
                            {order.courierName ? order.courierName[0] : 'R'}
                          </div>
                          <div>
                            <p className="text-xs font-black text-gray-900 dark:text-white">
                              {order.courierName || 'Rustam Ergashov'}
                            </p>
                            <div className="flex items-center space-x-1 text-[11px] font-bold text-[#2680eb]">
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                              <span>4.9/5</span>
                              <span className="text-gray-400 font-normal">&bull; Kuryer #K-704</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center space-x-1.5">
                          <a
                            href="https://t.me/jangoo_support_bot"
                            target="_blank"
                            rel="noreferrer"
                            className="w-8 h-8 rounded-full bg-blue-50 dark:bg-blue-950/50 text-[#2680eb] flex items-center justify-center"
                            title="Kuryerga xabar"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </a>
                          <a
                            href={`tel:${order.courierPhone || '+998908887766'}`}
                            className="w-8 h-8 rounded-full bg-[#7AC943] text-white flex items-center justify-center shadow-xs"
                            title="Qo'ng'iroq qilish"
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                        </div>
                      </div>
                    )}

                    {/* Direct Contact Buttons (Restaurant, Courier, Support Chat) */}
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      <a
                        href={`tel:${branch?.phone || '+998712008800'}`}
                        className="py-2 px-1 rounded-xl bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold flex items-center justify-center space-x-1 hover:bg-emerald-50 transition-colors shadow-2xs truncate"
                      >
                        <Phone className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span className="truncate">Restoran</span>
                      </a>

                      <a
                        href="tel:+998907776655"
                        className="py-2 px-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center justify-center space-x-1 transition-all shadow-xs active:scale-95 truncate"
                      >
                        <Bike className="w-3 h-3 shrink-0" />
                        <span className="truncate">Kuryer</span>
                      </a>

                      <a
                        href="https://t.me/jangoo_support_bot"
                        target="_blank"
                        rel="noreferrer"
                        className="py-2 px-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold flex items-center justify-center space-x-1 hover:bg-indigo-100 transition-colors shadow-2xs truncate"
                      >
                        <Headphones className="w-3 h-3 text-indigo-600 shrink-0" />
                        <span className="truncate">Yordam</span>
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
                    <span className="text-xs font-black text-red-800 dark:text-red-300">
                      Buyurtma bekor qilingan
                    </span>
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
                      {order.cancelledBy === 'customer' ? 'Mijoz' :
                       order.cancelledBy === 'restaurant' ? 'Oshxona' :
                       order.cancelledBy === 'courier' ? 'Kuryer' : 'Admin'}
                    </span>
                  </div>
                  {order.cancelReason && (
                    <p className="text-xs text-gray-700 dark:text-slate-300 pl-6">
                      Bekor qilish sababi: <span className="font-bold text-gray-900 dark:text-white">"{order.cancelReason}"</span>
                    </p>
                  )}
                </div>
              )}

              {/* Customer Note if present */}
              {order.note && (
                <div className="my-2 p-2 rounded-xl bg-gray-50 dark:bg-slate-800/80 border border-gray-200 dark:border-slate-700 text-xs text-gray-700 dark:text-slate-300">
                  <span className="font-bold text-gray-900 dark:text-white">Buyurtma eslatmasi: </span>
                  <span>{order.note}</span>
                </div>
              )}

              {/* Items List */}
              <div className="space-y-1.5 pt-2 border-t border-gray-100 dark:border-slate-800">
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
                      <span className="text-gray-700 dark:text-slate-300 font-medium">
                        {qty}x {itemTitle}
                      </span>
                      <span className="font-bold text-gray-900 dark:text-white">
                        {itemPrice.toLocaleString()} so'm
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Total & Action Buttons */}
              <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <div className="flex items-center space-x-1.5">
                    <span className="text-xs text-gray-500 dark:text-slate-400">{lang === 'uz' ? 'Jami:' : 'Итого:'} </span>
                    <span className="font-black text-sm text-emerald-700 dark:text-emerald-400">
                      {(order.total || 0).toLocaleString()} so'm
                    </span>
                  </div>
                  <span className="text-[10px] text-gray-400 font-semibold uppercase">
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
                      <span>Bekor qilish</span>
                    </button>
                  )}

                  {/* Locked indicator when kitchen already started cooking */}
                  {isActive && !canCustomerCancel && (
                    <button
                      onClick={() => setLockedNoticeOrder(lockedNoticeOrder === order.id ? null : order.id)}
                      className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[11px] font-bold flex items-center space-x-1 transition-all"
                      title="Oshxona tayyorlashni boshlagan, bekor qilib bo'lmaydi"
                    >
                      <Lock className="w-3.5 h-3.5 text-amber-600" />
                      <span>Bekor qilib bo'lmaydi</span>
                    </button>
                  )}

                  {order.status === 'completed' && (
                    order.customerRating ? (
                      <span className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-black flex items-center space-x-1">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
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
                        className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 hover:bg-amber-500 hover:text-white text-amber-700 dark:text-amber-300 transition-all text-xs font-black flex items-center space-x-1 active:scale-95"
                      >
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{lang === 'uz' ? 'Baholash' : 'Оценить'}</span>
                      </button>
                    )
                  )}

                  <button
                    onClick={() => handleReorder(order)}
                    className="px-3.5 py-1.5 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white dark:hover:bg-emerald-600 dark:hover:text-white transition-all text-xs font-black text-gray-800 dark:text-slate-200 flex items-center space-x-1.5 active:scale-95 shadow-2xs"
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
                    <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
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
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-5 border border-gray-100 dark:border-slate-800 shadow-2xl space-y-4 animate-scaleUp text-gray-900 dark:text-white">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-slate-800">
              <div className="flex items-center space-x-2 text-red-600 dark:text-red-400">
                <Ban className="w-5 h-5" />
                <h3 className="font-black text-base text-gray-900 dark:text-white">Buyurtmani bekor qilish</h3>
              </div>
              <button
                onClick={() => setCancellingOrder(null)}
                className="p-1 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-gray-600 dark:text-slate-300">
              #{cancellingOrder.id} raqamli buyurtmani bekor qilish sababini tanlang:
            </p>

            {/* Reasons Presets */}
            <div className="space-y-2">
              {CUSTOMER_CANCEL_REASONS.map((reason) => (
                <label
                  key={reason}
                  className={`flex items-center space-x-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition-all ${
                    selectedReason === reason
                      ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 font-bold text-emerald-900 dark:text-emerald-200'
                      : 'border-gray-200 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/50 text-gray-700 dark:text-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="cancel_reason"
                    value={reason}
                    checked={selectedReason === reason}
                    onChange={() => setSelectedReason(reason)}
                    className="w-4 h-4 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>

            {/* Custom Reason */}
            <div>
              <label className="block text-[11px] font-bold text-gray-500 dark:text-slate-400 mb-1">
                Boshqa sabab (ixtiyoriy):
              </label>
              <textarea
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="Sababni batafsil yozing..."
                rows={2}
                className="w-full text-xs p-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-gray-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {/* Modal Buttons */}
            <div className="flex space-x-2 pt-2">
              <button
                onClick={() => setCancellingOrder(null)}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 font-bold text-xs hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
              >
                Ortga qaytish
              </button>
              <button
                onClick={handleConfirmCancel}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs transition-colors shadow-md shadow-red-600/20 active:scale-95"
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
          <div className="bg-white dark:bg-[#242526] rounded-3xl max-w-sm w-full p-5 border border-gray-100 dark:border-[#3A3B3C] shadow-2xl space-y-4 text-gray-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-[#3A3B3C] pb-2.5">
              <div className="flex items-center space-x-2">
                <Star className="w-5 h-5 text-amber-400 fill-amber-400" />
                <h3 className="font-black text-sm">
                  {lang === 'uz' ? 'Buyurtmani baholang' : 'Оцените заказ'} (#{ratingOrder.id})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRatingOrder(null)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-[#3A3B3C] flex items-center justify-center"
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
                  <Star className={`w-8 h-8 ${star <= ratingStars ? 'text-amber-400 fill-amber-400' : 'text-gray-300 dark:text-slate-600'}`} />
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              placeholder={lang === 'uz' ? "Taom va kuryer xizmati haqida fikringiz (ixtiyoriy)..." : 'Ваш отзыв о заказе...'}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-gray-50 dark:bg-[#18191A] border border-gray-200 dark:border-[#3A3B3C] text-xs font-semibold focus:outline-hidden focus:border-[#7AC943]"
            />

            <div className="flex space-x-2">
              <button
                type="button"
                onClick={() => setRatingOrder(null)}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-[#3A3B3C] text-xs font-bold"
              >
                {lang === 'uz' ? 'Bekor qilish' : 'Отмена'}
              </button>
              <button
                type="button"
                onClick={() => {
                  rateOrder(ratingOrder.id, ratingStars, ratingComment);
                  setRatingOrder(null);
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#7AC943] hover:bg-[#6ab835] text-white text-xs font-black shadow-md"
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
