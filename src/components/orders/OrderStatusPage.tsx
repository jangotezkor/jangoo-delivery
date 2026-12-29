import React, { useRef, useState } from 'react';
import { ArrowLeft, Check, Clock, Copy, Headphones, MapPin, Phone, Store, WifiOff, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useBackLayer } from '../../hooks/useBackStack';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useNow } from '../../hooks/useNow';
import { branchPhone } from '../../utils/orderRules';
import { formatSum, openTelegramLink, telLink, telegramUrl } from '../../utils/format';
import { getEta, getOrderStatusView, getTimeline, paymentLabel } from '../../utils/orderStatusView';
import { toServerTime } from '../../utils/serverTime';
import { CustomerCancelControl } from './CustomerCancelControl';
import { CancelOrderDialog } from './CancelOrderDialog';
import { NotReceivedDialog } from './NotReceivedDialog';
import type { Order } from '../../types';

const TONE: Record<'active' | 'success' | 'danger', string> = {
  active: 'bg-brand-50 text-brand-800 dark:bg-brand-950/60 dark:text-brand-300',
  success: 'bg-brand-50 text-brand-800 dark:bg-brand-950/60 dark:text-brand-300',
  danger: 'bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-300',
};

const card = 'bg-white dark:bg-app-surface border border-gray-100 dark:border-app-border rounded-3xl p-4';

/** Full-screen status page of one order: status, ETA, timeline, details and help. */
export const OrderStatusPage: React.FC = () => {
  const { activeOrderId, closeOrderStatus, orders, lang, branches, appSettings, ordersSynced, ordersOffline, isAuthResolving, refreshOrders } = useApp();
  const ru = lang === 'ru';
  const now = useNow(15000, !!activeOrderId);
  const [cancelling, setCancelling] = useState<Order | null>(null);
  const [reporting, setReporting] = useState<Order | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'ok' | 'fail'>('idle');
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useBackLayer(!!activeOrderId, closeOrderStatus);
  useBodyScrollLock(!!activeOrderId);

  if (!activeOrderId) return null;

  const order = orders.find(o => o.id === activeOrderId);
  const branch = order ? branches.find(b => b.id === order.branchId) : undefined;
  const phone = order ? branchPhone(order, branches, appSettings) : '';
  const view = order ? getOrderStatusView(order, lang) : null;
  const eta = order ? getEta(order, toServerTime(now)) : null;
  const timeline = order ? getTimeline(order, lang) : [];
  const supportUrl = telegramUrl(appSettings.supportTelegram);

  const copy = async () => {
    if (!order) return;
    clearTimeout(copyTimer.current);
    try {
      await navigator.clipboard.writeText(order.id);
      setCopyState('ok');
    } catch {
      setCopyState('fail');
    }
    copyTimer.current = setTimeout(() => setCopyState('idle'), 2500);
  };

  // First non-finished step is "the current one" for assistive tech
  const currentKey = timeline.find(s => s.state === 'current')?.key ?? timeline.find(s => s.state === 'waiting')?.key;

  return (
    <div className="fixed inset-0 z-50 bg-gray-50 dark:bg-app-bg text-gray-900 dark:text-app-text">
      <div className="mx-auto max-w-lg h-full overflow-y-auto overscroll-contain">
        {/* Header */}
        <header className="sticky top-0 z-10 bg-gray-50/95 dark:bg-app-bg/95 backdrop-blur-sm px-2 pt-[env(safe-area-inset-top)] flex items-center gap-1 border-b border-gray-100 dark:border-app-border">
          <button
            type="button"
            onClick={closeOrderStatus}
            aria-label={ru ? 'Назад' : 'Orqaga'}
            className="min-h-11 min-w-11 rounded-full flex items-center justify-center hover:bg-gray-100 dark:hover:bg-app-raised"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="flex-1 min-w-0 truncate text-base font-extrabold">{ru ? 'Статус заказа' : 'Buyurtma holati'}</h2>
          {ordersOffline && (
            <span className="shrink-0 mr-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 text-xs font-bold">
              <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
              {ru ? 'Нет связи' : "Aloqa yo'q"}
            </span>
          )}
        </header>

        <div className="p-4 pb-[calc(2rem+env(safe-area-inset-bottom))] space-y-4">
          {!order || !view || !eta ? (
            isAuthResolving || (!ordersSynced && !ordersOffline) ? (
              <div className="flex justify-center py-24" role="status" aria-label={ru ? 'Загрузка' : 'Yuklanmoqda'}>
                <div className="w-8 h-8 border-4 border-brand-700 border-t-transparent rounded-full animate-spin motion-reduce:animate-none" />
              </div>
            ) : !ordersSynced ? (
              <div className={`${card} text-center py-10`}>
                <h3 className="text-lg font-black">{ru ? 'Нет связи' : "Aloqa yo'q"}</h3>
                <p className="text-sm text-gray-500 dark:text-app-muted mt-1">
                  {ru ? 'Не удалось загрузить заказ.' : "Buyurtmani yuklab bo'lmadi."}
                </p>
                <button
                  type="button"
                  onClick={refreshOrders}
                  className="mt-4 min-h-11 px-6 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold"
                >
                  {ru ? 'Повторить' : 'Qayta urinish'}
                </button>
              </div>
            ) : (
              <div className={`${card} text-center py-10`}>
                <h3 className="text-lg font-black">{ru ? 'Заказ не найден' : 'Buyurtma topilmadi'}</h3>
                <p className="text-sm text-gray-500 dark:text-app-muted mt-1">
                  {ru ? 'Возможно, заказ убран из истории или сделан с другого аккаунта.' : "Buyurtma tarixdan olib tashlangan yoki boshqa akkauntdan berilgan bo'lishi mumkin."}
                </p>
                <button
                  type="button"
                  onClick={closeOrderStatus}
                  className="mt-4 min-h-11 px-6 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold"
                >
                  {ru ? 'Назад' : 'Orqaga'}
                </button>
              </div>
            )
          ) : (
            <>
              {/* Status */}
              <section className={card}>
                <div aria-live="polite">
                  <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${TONE[view.tone]}`}>{view.label}</span>
                  <h3 className="mt-3 text-xl font-black leading-snug break-words">{view.headline}</h3>
                </div>
                {eta.kind !== 'none' && (
                  <div className="mt-3 flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-app-text">
                    <Clock className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0" aria-hidden="true" />
                    <span>
                      {eta.kind === 'left'
                        ? ru ? `Осталось ~${eta.minutes} мин` : `~${eta.minutes} daqiqa qoldi`
                        : ru ? 'Немного задерживается' : 'Biroz kechikyapti'}
                    </span>
                  </div>
                )}
                {eta.kind === 'late' && phone && (
                  <a
                    href={telLink(phone)}
                    className="mt-3 min-h-11 px-4 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold inline-flex items-center gap-2"
                  >
                    <Phone className="w-4 h-4" aria-hidden="true" />
                    {ru ? 'Позвонить на кухню' : "Oshxonaga qo'ng'iroq"}
                  </a>
                )}
              </section>

              {/* Delivery code: the customer tells it to the courier at hand-over */}
              {order.status === 'delivering' && order.deliveryType !== 'pickup' && order.deliveryCode && (
                <section className={`${card} text-center`}>
                  <h3 className="text-sm font-extrabold">{ru ? 'Код доставки' : 'Yetkazish kodi'}</h3>
                  <p className="mt-2 font-mono text-4xl font-black tracking-[0.3em] select-all">{order.deliveryCode}</p>
                  <p className="mt-2 text-sm text-gray-600 dark:text-app-muted">
                    {ru
                      ? 'Назвав код, вы подтверждаете получение. Называйте его курьеру только когда еда у вас в руках.'
                      : "Kodni aytsangiz, buyurtmani olgan hisoblanasiz. Uni kuryerga faqat taom qo'lingizda bo'lganda ayting."}
                  </p>
                </section>
              )}

              {/* Order number */}
              <section className={`${card} flex items-center gap-3`}>
                <div className="min-w-0 flex-1">
                  {/* The copy feedback replaces the label: no reserved line, no layout jump */}
                  <p
                    role="status"
                    className={`text-xs font-semibold ${
                      copyState === 'ok' ? 'text-brand-800 dark:text-brand-300' : copyState === 'fail' ? 'text-red-700 dark:text-red-400' : 'text-gray-500 dark:text-app-muted'
                    }`}
                  >
                    {copyState === 'ok'
                      ? ru ? 'Скопировано' : 'Nusxa olindi'
                      : copyState === 'fail'
                        ? ru ? 'Не удалось скопировать' : 'Nusxa olinmadi'
                        : ru ? 'Номер заказа' : 'Buyurtma raqami'}
                  </p>
                  <p className="font-mono text-base font-bold break-all select-all">#{order.id}</p>
                </div>
                <button
                  type="button"
                  onClick={copy}
                  aria-label={ru ? 'Скопировать номер заказа' : 'Buyurtma raqamini nusxalash'}
                  className="min-h-11 min-w-11 rounded-xl border border-gray-200 dark:border-app-border flex items-center justify-center hover:bg-gray-50 dark:hover:bg-app-raised shrink-0"
                >
                  {copyState === 'ok' ? <Check className="w-5 h-5 text-brand-700 dark:text-brand-400" /> : <Copy className="w-5 h-5" />}
                </button>
              </section>

              {/* Cancel */}
              <CustomerCancelControl order={order} onRequestCancel={setCancelling} />

              {/* Timeline */}
              <section className={card} aria-label={ru ? 'Ход заказа' : 'Buyurtma jarayoni'}>
                <ol>
                  {timeline.map((step, i) => {
                    const last = i === timeline.length - 1;
                    const done = step.state === 'done';
                    const cur = step.state === 'current';
                    const cancelled = step.state === 'cancelled';
                    return (
                      <li key={step.key} aria-current={step.key === currentKey ? 'step' : undefined} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border-2 ${
                              cancelled
                                ? 'bg-red-700 border-red-700 text-white'
                                : done
                                  ? 'bg-brand-700 border-brand-700 text-white'
                                  : cur
                                    ? 'border-brand-700 bg-white dark:bg-app-surface'
                                    : 'border-gray-300 dark:border-app-hover bg-white dark:bg-app-surface'
                            }`}
                          >
                            {cancelled ? <X className="w-3.5 h-3.5" aria-hidden="true" /> : done ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : cur ? <span className="w-2 h-2 rounded-full bg-brand-700 animate-pulse motion-reduce:animate-none" /> : null}
                          </span>
                          {!last && <span className={`w-0.5 flex-1 min-h-6 ${done ? 'bg-brand-700' : 'bg-gray-200 dark:bg-app-hover'}`} />}
                        </div>
                        <div className={`min-w-0 flex-1 flex items-start justify-between gap-2 ${last ? '' : 'pb-4'}`}>
                          <span
                            className={`text-sm leading-6 ${
                              cancelled ? 'font-bold text-red-700 dark:text-red-400' : done || cur ? 'font-bold text-gray-900 dark:text-white' : 'font-medium text-gray-500 dark:text-app-muted'
                            }`}
                          >
                            {step.label}
                          </span>
                          {step.time && <span className="text-xs leading-6 text-gray-500 dark:text-app-muted shrink-0">{step.time}</span>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>

              {/* Details */}
              <section className={`${card} space-y-3`}>
                <div className="flex items-start gap-2 text-sm">
                  {order.deliveryType === 'pickup' ? <Store className="w-4 h-4 mt-0.5 text-brand-700 dark:text-brand-400 shrink-0" aria-hidden="true" /> : <MapPin className="w-4 h-4 mt-0.5 text-brand-700 dark:text-brand-400 shrink-0" aria-hidden="true" />}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-gray-500 dark:text-app-muted">
                      {order.deliveryType === 'pickup' ? (ru ? 'Самовывоз' : 'Olib ketish') : ru ? 'Адрес доставки' : 'Yetkazish manzili'}
                    </p>
                    <p className="font-semibold break-words">
                      {order.deliveryType === 'pickup' ? (branch ? (ru ? branch.nameRu : branch.nameUz) : order.address) : order.address}
                    </p>
                  </div>
                </div>

                <ul className="space-y-1.5 pt-3 border-t border-gray-100 dark:border-app-border">
                  {(order.items || []).map((item: any, idx: number) => {
                    const qty = item.quantity || 1;
                    const title = item.product ? (ru ? item.product.titleRu || item.product.titleUz : item.product.titleUz || item.product.titleRu) : item.title || item.name || (ru ? 'Блюдо' : 'Taom');
                    const price = typeof item.totalItemPrice === 'number' ? item.totalItemPrice : (item.product?.price ?? item.price ?? 0) * qty;
                    return (
                      <li key={idx} className="flex items-start justify-between gap-3 text-sm">
                        <span className="min-w-0 break-words text-gray-700 dark:text-app-text">{qty} × {title}</span>
                        <span className="font-semibold shrink-0">{formatSum(price)}</span>
                      </li>
                    );
                  })}
                </ul>

                <div className="pt-3 border-t border-gray-100 dark:border-app-border space-y-1 text-sm">
                  {order.deliveryFee > 0 && (
                    <div className="flex justify-between text-gray-600 dark:text-app-muted">
                      <span>{ru ? 'Доставка' : 'Yetkazish'}</span>
                      <span>{formatSum(order.deliveryFee)}</span>
                    </div>
                  )}
                  {order.discount > 0 && (
                    <div className="flex justify-between text-gray-600 dark:text-app-muted">
                      <span>{ru ? 'Скидка' : 'Chegirma'}</span>
                      <span>−{formatSum(order.discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-black">
                    <span>{ru ? 'Итого' : 'Jami'}</span>
                    <span>{formatSum(order.total)} {ru ? 'сум' : "so'm"}</span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-app-muted">
                    {ru ? 'Оплата' : "To'lov"}: {paymentLabel(order.paymentMethod, lang)}
                  </p>
                </div>
              </section>

              {/* Help */}
              <section className={card}>
                <h3 className="text-sm font-extrabold mb-3">{ru ? 'Возникла проблема?' : "Muammo bo'ldimi?"}</h3>
                {order.notReceivedAt ? (
                  <p role="status" className="mb-3 text-sm font-semibold text-amber-800 dark:text-amber-400">
                    {ru ? 'Ваше сообщение отправлено администратору. Мы свяжемся с вами.' : "Xabaringiz administratorga yuborilgan. Siz bilan bog'lanamiz."}
                  </p>
                ) : order.canReportNotReceived ? (
                  <button
                    type="button"
                    onClick={() => setReporting(order)}
                    className="mb-2 w-full min-h-11 px-3 rounded-xl border border-red-200 dark:border-red-900 text-sm font-bold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    {ru ? 'Я не получил заказ' : 'Buyurtmani olmadim'}
                  </button>
                ) : null}
                <div className="flex flex-col min-[400px]:flex-row gap-2">
                  {phone && (
                    <a
                      href={telLink(phone)}
                      className="flex-1 basis-0 min-w-0 min-h-11 px-3 rounded-xl border border-gray-200 dark:border-app-border text-sm font-bold flex items-center justify-center gap-2 hover:bg-gray-50 dark:hover:bg-app-raised"
                    >
                      <Phone className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0" aria-hidden="true" />
                      <span className="truncate">{ru ? 'Позвонить на кухню' : "Oshxonaga qo'ng'iroq"}</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => openTelegramLink(supportUrl)}
                    className="flex-1 basis-0 min-w-0 min-h-11 px-3 rounded-xl border border-gray-200 dark:border-app-border text-sm font-bold flex items-center justify-center gap-2 hover:bg-gray-50 dark:hover:bg-app-raised"
                  >
                    <Headphones className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">{ru ? 'Помощь' : 'Yordam'}</span>
                  </button>
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      <CancelOrderDialog order={cancelling} onClose={() => setCancelling(null)} />
      <NotReceivedDialog order={reporting} onClose={() => setReporting(null)} />
    </div>
  );
};
