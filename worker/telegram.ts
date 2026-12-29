// =========================================================================
// TELEGRAM BOTS: customer bot + staff bot (@Jangoo_service_bot)
// =========================================================================

import type { Env } from './index';
import { escapeHtml, normalizePhone, randomToken, rateLimit, safeEqual } from './security';
import { formatSum } from './http';
import { isLoyaltyEnabled, welcomeCoins } from './loyalty';
import {
  CUSTOMER_VISIBLE_SQL,
  STAFF_STATUS_PERMISSIONS,
  claimTelegramUpdate,
  customerStatusText,
  performStaffTransition,
} from './orderStatus';
import {
  RATING_COMMENT_MAX,
  type Rating,
  type RatingOrder,
  canRateCourier,
  claimSurvey,
  getRating,
  loadRatingOrder,
  ownsOrder,
  saveRating,
} from './ratings';
import { canReportNotReceived, claimNotReceived } from './delivery';

export const DEFAULT_WEBAPP_URL = 'https://jangoo-delivery.jangotezkor.workers.dev';

export function webappUrlOf(env: Env): string {
  return env.WEBAPP_URL || DEFAULT_WEBAPP_URL;
}

/**
 * Telegram sends the secret configured with setWebhook(secret_token=...) in this
 * header. Requests without the right secret are rejected (fail closed).
 */
export async function isTelegramRequestAuthentic(request: Request, env: Env): Promise<boolean> {
  const expected = env.TELEGRAM_WEBHOOK_SECRET;
  if (!expected) return false;
  const got = request.headers.get('X-Telegram-Bot-Api-Secret-Token') || '';
  return safeEqual(got, expected);
}

export type TelegramSendResult = { ok: true } | { ok: false; status: number; retryAfter?: number };

export interface TelegramJob {
  type: 'TG_SEND';
  bot: 'customer' | 'staff';
  chatId: number;
  text: string;
  replyMarkup?: unknown;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * One sendMessage call with Telegram flood-control handling: on 429 waits retry_after
 * (up to maxWaitS in total), on an HTML parse error retries once as plain text.
 */
export async function sendTelegram(
  token: string | undefined,
  chatId: number,
  text: string,
  replyMarkup: unknown = null,
  opts: { maxWaitS?: number } = {},
): Promise<TelegramSendResult> {
  if (!token) return { ok: false, status: 0 };
  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  const maxWaitS = opts.maxWaitS ?? 3;
  let waitedS = 0;
  let html = true;
  for (let attempt = 0; attempt < 4; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          ...(html ? { text, parse_mode: 'HTML' } : { text: text.replace(/<[^>]*>/g, '') }),
          // Telegram rejects reply_markup: null with 400 "object expected as reply markup"
          ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
        }),
      });
    } catch (e) {
      console.error('sendTelegram network error:', e);
      if (waitedS + 0.5 > maxWaitS) return { ok: false, status: 0 };
      waitedS += 0.5;
      await sleep(500);
      continue;
    }
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => null)) as any;
    if (res.status === 429) {
      const retryAfter = Math.max(1, Number(body?.parameters?.retry_after) || 1);
      if (waitedS + retryAfter > maxWaitS) return { ok: false, status: 429, retryAfter };
      waitedS += retryAfter;
      await sleep(retryAfter * 1000);
      continue;
    }
    if (res.status === 400 && html && /parse|entit/i.test(String(body?.description || ''))) {
      html = false;
      continue;
    }
    console.warn('sendTelegram failed:', res.status, body?.description);
    return { ok: false, status: res.status };
  }
  return { ok: false, status: 429, retryAfter: 1 };
}

/** Send now; if Telegram is rate limiting us, hand the message to ORDER_QUEUE instead of dropping it. */
export async function deliverTelegram(
  env: Env,
  bot: 'customer' | 'staff',
  chatId: number,
  text: string,
  replyMarkup: unknown = null,
  opts: { maxWaitS?: number } = {},
): Promise<'sent' | 'queued' | 'failed'> {
  const token = bot === 'staff' ? env.STAFF_BOT_TOKEN : env.BOT_TOKEN;
  const r = await sendTelegram(token, chatId, text, replyMarkup, opts);
  if (r.ok) return 'sent';
  if (r.status === 429 && env.ORDER_QUEUE) {
    try {
      const job: TelegramJob = { type: 'TG_SEND', bot, chatId, text, replyMarkup: replyMarkup ?? undefined };
      await env.ORDER_QUEUE.send(job, { delaySeconds: Math.min(60, Math.ceil(r.retryAfter || 2)) });
      return 'queued';
    } catch (e) {
      console.error('Telegram queue fallback failed:', e);
    }
  }
  return 'failed';
}

/** Queue consumer side of deliverTelegram. Returns retryAfterS when the message should be retried later. */
export async function runTelegramJob(env: Env, job: TelegramJob): Promise<{ retryAfterS?: number }> {
  const token = job.bot === 'staff' ? env.STAFF_BOT_TOKEN : env.BOT_TOKEN;
  const r = await sendTelegram(token, Number(job.chatId), String(job.text || ''), job.replyMarkup ?? null, { maxWaitS: 5 });
  if (!r.ok && r.status === 429) return { retryAfterS: Math.min(60, Math.ceil(r.retryAfter || 2)) };
  return {};
}

async function tgCall(token: string | undefined, method: string, payload: Record<string, unknown>): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Always called once per callback query, so the button spinner stops. */
async function answerCallback(token: string | undefined, id: string, text?: string, showAlert = false) {
  await tgCall(token, 'answerCallbackQuery', { callback_query_id: id, ...(text ? { text, show_alert: showAlert } : {}) });
}

/** Replaces the inline keyboard of the message the button was on (null/empty = remove buttons). */
async function setMessageButtons(token: string | undefined, message: any, inline_keyboard: any[][] | null) {
  if (!message?.chat?.id || !message?.message_id) return;
  await tgCall(token, 'editMessageReplyMarkup', {
    chat_id: message.chat.id,
    message_id: message.message_id,
    reply_markup: { inline_keyboard: inline_keyboard && inline_keyboard.length ? inline_keyboard : [] },
  });
}

const STALE_BUTTON_TEXT = 'Bu xabar eskirgan. /start ni bosing.';
const PRIVATE_ONLY_TEXT = 'Bot faqat shaxsiy chatda ishlaydi.';

/** Both bots work only one-to-one: in a group, members would see codes and could press each other's buttons. */
const isSharedChat = (chat: any) => Boolean(chat?.type) && chat.type !== 'private';

const contactKeyboard = (label: string) => ({
  keyboard: [[{ text: label, request_contact: true }]],
  resize_keyboard: true,
  one_time_keyboard: true,
});

/** Returns the verified phone from a shared contact, or null if it is someone else's contact. */
function ownContactPhone(message: any): string | null {
  const c = message?.contact;
  if (!c || !message.from || c.user_id !== message.from.id) return null;
  const phone = normalizePhone(c.phone_number);
  return phone.length >= 10 ? phone : null;
}

const STATUS_LABELS: Record<string, string> = {
  received: 'Yuborildi ⏱',
  cooking: 'Oshxonada pishirilmoqda 🍳',
  ready: 'Tayyor 📦',
  delivering: "Kuryer yo'lda 🛵",
  completed: 'Yetkazib berildi ✅',
  cancelled: 'Bekor qilingan ❌',
};

const CUSTOMER_BOT_USERNAME = 'jangoo_tezkor_bot';

interface SupportInfo {
  phone: string;
  telegram: string; // without @
  hours: string;
}

/** Support contacts come from app_settings (one source for the bot and the Mini App). */
async function loadSupport(env: Env): Promise<SupportInfo> {
  const row = await env.DB.prepare(
    "SELECT support_phone as phone, support_telegram as telegram, support_working_hours as hours FROM app_settings WHERE id = 'global'",
  )
    .first<any>()
    .catch(() => null);
  return {
    phone: String(row?.phone || '+998 (71) 200-88-00'),
    telegram: String(row?.telegram || '@Jangoo_Tezkor_bot').replace(/^@/, '').trim(),
    hours: String(row?.hours || 'Har kuni 09:00–02:00'),
  };
}

function contactText(s: SupportInfo): string {
  const tgLine = s.telegram.toLowerCase() === CUSTOMER_BOT_USERNAME ? 'shu chatga yozing' : `@${escapeHtml(s.telegram)}`;
  return (
    `📞 <b>JanGO aloqa markazi</b>\n\n` +
    `☎️ Telefon: ${escapeHtml(s.phone)}\n` +
    `💬 Telegram: ${tgLine}\n` +
    `⏱ Ish vaqti: ${escapeHtml(s.hours)}`
  );
}

/** "Write to operator" button, only when support is a different account than this bot. */
function supportRow(s: SupportInfo): any[][] {
  if (!s.telegram || s.telegram.toLowerCase() === CUSTOMER_BOT_USERNAME) return [];
  return [[{ text: '💬 Operatorga yozish', url: `https://t.me/${s.telegram}` }]];
}

async function branchesText(env: Env, s: SupportInfo, estimatedMinutes = 30): Promise<string> {
  const { results } = await env.DB.prepare(
    "SELECT name_uz as name, address_uz as address, work_hours as hours, phone FROM branches WHERE status = 'active' ORDER BY id",
  )
    .all<any>()
    .catch(() => ({ results: [] as any[] }));
  const list = (results || [])
    .map(
      (b: any) =>
        `🏢 <b>${escapeHtml(b.name)}</b>\n${escapeHtml(b.address || '')}\n⏱ ${escapeHtml(b.hours || s.hours)} · 📞 ${escapeHtml(b.phone || s.phone)}`,
    )
    .join('\n\n');
  return `📍 <b>JanGO restoranlari</b>\n\n${list || escapeHtml(s.phone)}\n\n<i>Buvayda tumani bo'ylab ~${estimatedMinutes} daqiqada yetkazamiz.</i> 🛵`;
}

/** Customer reply keyboard. The share-phone button is shown only until the account is linked. */
function customerKeyboard(linked: boolean) {
  // Plain text buttons: web_app reply-keyboard launches arrive with empty initData, so the app
  // is opened through inline web_app buttons instead (see the text handlers in the webhook).
  const keyboard: any[][] = [
    [{ text: '🍔 Buyurtma berish' }],
    [{ text: '📦 Buyurtmalarim' }, { text: '🎁 Aksiyalar' }],
  ];
  if (!linked) keyboard.push([{ text: '📱 Telefon raqamni ulashish', request_contact: true }]);
  return {
    keyboard,
    resize_keyboard: true,
    is_persistent: true,
    input_field_placeholder: linked ? 'Pastdagi tugmadan taom tanlang' : 'Avval raqamingizni ulashing',
  };
}

// -------------------------------------------------------------------------
// RATINGS (customer bot)
// -------------------------------------------------------------------------

/** rf = food stars, rc = courier stars, rm = leave a comment. At most 45 bytes (Telegram allows 64). */
const RATING_CALLBACK_RE = /^(?:(rf|rc)\|([A-Za-z0-9_-]{3,40})\|([1-5])|(rm)\|([A-Za-z0-9_-]{3,40}))$/;
const COMMENT_PROMPT_RE = /^Izoh: buyurtma #([A-Za-z0-9_-]{3,40})(?=\s|$)/;
/** Reply-keyboard buttons: never taken for a comment. */
const MENU_TEXTS = ['🍔 Buyurtma berish', 'Buyurtma berish', '📦 Buyurtmalarim', '🎁 Aksiyalar'];
const SURVEY_QUESTION = '\n\n⭐ <b>Taom sizga yoqdimi? Baholang:</b>';
const NOT_YOURS_TEXT = 'Bu buyurtma sizga tegishli emas.';
const NOT_COMPLETED_TEXT = 'Buyurtma hali yakunlanmagan.';
const CANCELLED_TEXT = 'Buyurtma bekor qilingan.';
const NOT_FOUND_TEXT = 'Buyurtma topilmadi.';
const COMMENT_EXISTS_TEXT = 'Izohingiz avval saqlangan';
const NOT_RECEIVED_RE = /^nr\|([A-Za-z0-9_-]{3,40})$/;
const CODE_PROMPT_RE = /^Yetkazish kodi: buyurtma #([A-Za-z0-9_-]{3,40})(?=\s|$)/;

const notReceivedRow = (orderId: string) => [{ text: '❌ Buyurtmani olmadim', callback_data: `nr|${orderId}` }];

function trackingRow(env: Env, orderId?: string) {
  return [{ text: '📦 Buyurtmani kuzatish', web_app: { url: `${webappUrlOf(env)}?tab=orders${orderId ? `&order=${encodeURIComponent(orderId)}` : ''}` } }];
}

const starRow = (kind: 'rf' | 'rc', orderId: string) => [1, 2, 3, 4, 5].map(n => ({ text: `${n}⭐`, callback_data: `${kind}|${orderId}|${n}` }));

/** The "order completed" message at its current step: food question, courier question or thanks. */
function ratingView(env: Env, order: RatingOrder, rating: Rating | null): { text: string; rows: any[][] } {
  const base = customerStatusText(escapeHtml(order.id), 'completed', '', order.delivery_type || 'delivery') || '';
  const rows: any[][] = [];
  let text: string;
  if (!rating) {
    text = base + SURVEY_QUESTION;
    rows.push(starRow('rf', order.id));
  } else if (canRateCourier(order) && !rating.courierStars) {
    text = `${base}\n\nTaom: ${rating.foodStars}⭐\n🛵 <b>Kuryer xizmatini baholang:</b>`;
    rows.push(starRow('rc', order.id));
  } else {
    const courier = rating.courierStars ? ` · Kuryer: ${rating.courierStars}⭐` : '';
    text = `${base}\n\nTaom: ${rating.foodStars}⭐${courier}\n\n🙏 <b>Bahoyingiz uchun rahmat!</b>`;
    if (!rating.comment) rows.push([{ text: '✍️ Izoh qoldirish', callback_data: `rm|${order.id}` }]);
  }
  if (canReportNotReceived(order)) rows.push(notReceivedRow(order.id));
  rows.push(trackingRow(env, order.id));
  return { text, rows };
}

async function sendCommentPrompt(env: Env, chatId: number, orderId: string) {
  await deliverTelegram(env, 'customer', chatId, `Izoh: buyurtma #${orderId}\n\nFikringizni shu xabarga javob qilib yozing (${RATING_COMMENT_MAX} belgigacha).`, {
    force_reply: true,
    input_field_placeholder: 'Fikringizni yozing',
  });
}

/** The customer account linked to this Telegram user that the order belongs to, or null. */
async function ratingOwner(env: Env, telegramId: unknown, order: RatingOrder): Promise<{ id: string; phone: string } | null> {
  const { results } = await env.DB.prepare('SELECT id, phone FROM users WHERE telegram_id = ?').bind(Number(telegramId)).all<{ id: string; phone: string }>();
  return (results || []).find(u => ownsOrder(order, u.phone)) || null;
}

async function handleRatingCallback(env: Env, cb: any, match: RegExpExecArray) {
  const token = env.BOT_TOKEN;
  const kind = match[1] || match[4];
  const orderId = match[2] || match[5];
  const stars = Number(match[3]);
  const chatId = cb.message?.chat?.id;
  let answerText: string | undefined;
  let alert = false;
  let after: (() => Promise<unknown>) | null = null;

  const deny = (text: string) => {
    answerText = text;
    alert = true;
  };
  const rerender = async () => {
    if (!chatId || !cb.message?.message_id) return;
    const order = await loadRatingOrder(env.DB, orderId);
    if (!order || order.status !== 'completed') return;
    const view = ratingView(env, order, await getRating(env.DB, orderId));
    await tgCall(token, 'editMessageText', {
      chat_id: chatId,
      message_id: cb.message.message_id,
      text: view.text,
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: view.rows },
    });
  };
  const removeRatingButtons = () => setMessageButtons(token, cb.message, [trackingRow(env, orderId)]);

  try {
    const order = await loadRatingOrder(env.DB, orderId);
    const owner = order ? await ratingOwner(env, cb.from?.id, order) : null;
    if (!order) {
      deny(NOT_FOUND_TEXT);
      after = removeRatingButtons;
    } else if (!owner) {
      deny(NOT_YOURS_TEXT);
    } else if (order.status === 'cancelled') {
      deny(CANCELLED_TEXT);
      after = removeRatingButtons;
    } else if (order.status !== 'completed') {
      // It may be completed again, so the buttons stay
      deny(NOT_COMPLETED_TEXT);
    } else {
      const who = { userId: owner.id, phone: owner.phone, source: 'bot' as const };
      const current = kind === 'rf' ? null : await getRating(env.DB, orderId);
      if (kind !== 'rf' && !current) {
        after = rerender; // the food comes first
      } else if (kind === 'rm') {
        if (current!.comment) {
          answerText = COMMENT_EXISTS_TEXT;
          after = rerender;
        } else {
          after = () => sendCommentPrompt(env, Number(chatId ?? cb.from.id), orderId);
        }
      } else if (kind === 'rc' && !current!.courierStars && !canRateCourier(order)) {
        deny("Bu buyurtmada kuryerni baholab bo'lmaydi.");
        after = rerender;
      } else {
        const r = await saveRating(env.DB, order, kind === 'rf' ? { ...who, foodStars: stars } : { ...who, courierStars: stars });
        if (!r.ok) {
          deny(NOT_COMPLETED_TEXT);
        } else {
          const saved = kind === 'rf' ? r.rating.foodStars : r.rating.courierStars;
          answerText = r.stored ? `Rahmat! ${saved}⭐` : `Bahoyingiz avval saqlangan: ${saved}⭐`;
          after = rerender;
        }
      }
    }
  } catch (e) {
    console.error('Rating callback error:', e);
    deny("Xatolik yuz berdi. Qayta urinib ko'ring.");
    after = null;
  }
  // Exactly one answer per press, then the message is updated
  await answerCallback(token, cb.id, answerText, alert);
  if (after) await after();
}

/** The customer replied to the comment prompt. */
async function handleRatingComment(env: Env, message: any, orderId: string, text: string) {
  const chatId: number = message.chat.id;
  if (text.length > RATING_COMMENT_MAX) {
    await deliverTelegram(env, 'customer', chatId, `Izoh juda uzun. ${RATING_COMMENT_MAX} belgigacha qisqartirib, qayta yuboring.`);
    await sendCommentPrompt(env, chatId, orderId);
    return;
  }
  const say = (reply: string) => deliverTelegram(env, 'customer', chatId, reply, customerKeyboard(true));
  const order = await loadRatingOrder(env.DB, orderId);
  const owner = order ? await ratingOwner(env, message.from?.id, order) : null;
  if (!order || !owner) return say(NOT_YOURS_TEXT);
  if (order.status !== 'completed') return say(order.status === 'cancelled' ? CANCELLED_TEXT : NOT_COMPLETED_TEXT);
  const r = await saveRating(env.DB, order, { comment: text, userId: owner.id, phone: owner.phone, source: 'bot' });
  if (!r.ok) return say(r.reason === 'need_food' ? 'Avval taomni baholang.' : NOT_COMPLETED_TEXT);
  return say(r.stored ? '✅ Izohingiz saqlandi. Rahmat!' : COMMENT_EXISTS_TEXT);
}

// -------------------------------------------------------------------------
// "NOT RECEIVED" (customer bot)
// -------------------------------------------------------------------------

/** Takes only the "not received" button off the pressed message; the other buttons stay. */
async function removeNotReceivedButton(token: string | undefined, message: any) {
  const rows: any[][] = message?.reply_markup?.inline_keyboard || [];
  if (!rows.length) return;
  const kept = rows.map(row => row.filter(b => !String(b?.callback_data || '').startsWith('nr|'))).filter(row => row.length > 0);
  await setMessageButtons(token, message, kept);
}

async function handleNotReceivedCallback(env: Env, cb: any, orderId: string) {
  const token = env.BOT_TOKEN;
  let answerText: string;
  let removeButton = false;
  let alertAdmins = false;
  try {
    const order = await loadRatingOrder(env.DB, orderId);
    const owner = order ? await ratingOwner(env, cb.from?.id, order) : null;
    if (!order) {
      answerText = NOT_FOUND_TEXT;
    } else if (!owner) {
      answerText = NOT_YOURS_TEXT;
    } else if (!(await rateLimit(env.DB, `not-received:${owner.id}`, 10, 10 * 60_000))) {
      answerText = "Juda ko'p so'rov. Birozdan keyin urinib ko'ring.";
    } else {
      // The database decides: an old or forged button can't get past these rules
      const result = await claimNotReceived(env.DB, orderId);
      const answers = {
        stored: "Xabaringiz administratorga yuborildi. Siz bilan bog'lanamiz.",
        already: 'Xabaringiz avval yuborilgan.',
        confirmed_by_code: "Buyurtma siz aytgan kod bilan topshirilgan. Muammo bo'lsa, qo'ng'iroq qiling.",
        expired: "Xabar berish muddati (24 soat) o'tgan. Qo'ng'iroq qiling.",
        not_completed: order.status === 'cancelled' ? CANCELLED_TEXT : NOT_COMPLETED_TEXT,
        pickup: 'Bu olib ketiladigan buyurtma.',
      };
      answerText = answers[result];
      removeButton = result !== 'not_completed';
      alertAdmins = result === 'stored';
    }
  } catch (e) {
    console.error('Not received callback error:', e);
    answerText = "Xatolik yuz berdi. Qayta urinib ko'ring.";
  }
  await answerCallback(token, cb.id, answerText, true);
  if (removeButton) await removeNotReceivedButton(token, cb.message);
  if (alertAdmins) await notifyAdminsAboutOrder(env, orderId, 'not_received').catch(e => console.error('Not received alert error:', e));
}

// -------------------------------------------------------------------------
// CUSTOMER BOT
// -------------------------------------------------------------------------

// Bot names, descriptions and command menus. Bump the version to push new texts to Telegram;
// the marker row lives in telegram_updates (bot='profile') with a far-future created_at so pruning skips it.
const BOT_PROFILE_VERSION = 20261221;

async function syncBotProfiles(env: Env): Promise<void> {
  try {
    const claim = await env.DB
      .prepare('INSERT OR IGNORE INTO telegram_updates (bot, update_id, created_at) VALUES (?, ?, ?)')
      .bind('profile', BOT_PROFILE_VERSION, 9e15)
      .run();
    if (!claim.meta?.changes) return;
    const c = env.BOT_TOKEN;
    const st = env.STAFF_BOT_TOKEN;
    const results = await Promise.all([
      tgCall(c, 'setMyName', { name: 'JanGO Tezkor' }),
      tgCall(c, 'setMyShortDescription', { short_description: '⚡ JanGO — ~30 daqiqada yetkazib berish. Lavash, burger va boshqa taomlar.' }),
      tgCall(c, 'setMyShortDescription', { short_description: '⚡ JanGO — доставка за ~30 минут. Лаваш, бургеры и другие блюда.', language_code: 'ru' }),
      tgCall(c, 'setMyDescription', { description: "JanGO — Buvaydada tezkor yetkazib berish.\n\n🍔 Menyu, buyurtma berish va buyurtma holati — barchasi shu botda. Boshlash uchun /start ni bosing." }),
      tgCall(c, 'setMyDescription', { description: 'JanGO — быстрая доставка в Бувайде.\n\n🍔 Меню, оформление и статус заказа — всё в этом боте. Нажмите /start.', language_code: 'ru' }),
      tgCall(c, 'setMyCommands', { commands: [
        { command: 'start', description: 'Boshlash / menyu' },
        { command: 'menu', description: 'Menyuni ochish' },
        { command: 'status', description: 'Buyurtmam holati' },
        { command: 'aloqa', description: 'Aloqa va restoranlar' },
        { command: 'yordam', description: 'Yordam' },
      ] }),
      tgCall(c, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Buyurtma berish', web_app: { url: webappUrlOf(env) } } }),
      tgCall(st, 'setMyName', { name: 'JanGO Xodimlar' }),
      tgCall(st, 'setMyShortDescription', { short_description: 'JanGO xodimlari uchun: buyurtmalar va holatlar. Mijozlar uchun: @Jangoo_Tezkor_bot' }),
      tgCall(st, 'setMyDescription', { description: "JanGO xodimlari (oshxona, kuryer, admin) uchun bot: yangi buyurtmalar va ularning holatini boshqarish.\n\nBuyurtma berish uchun mijozlar botiga o'ting: @Jangoo_Tezkor_bot" }),
      tgCall(st, 'setMyCommands', { commands: [
        { command: 'start', description: 'Boshlash' },
        { command: 'buyurtmalar', description: 'Faol buyurtmalar' },
        { command: 'statistika', description: 'Bugungi statistika' },
      ] }),
    ]);
    if (results.some(ok => !ok)) {
      // Retry later, not on every update: the marker becomes an ordinary row that is pruned after 2 days
      await env.DB.prepare("UPDATE telegram_updates SET created_at = ? WHERE bot = 'profile' AND update_id = ?").bind(Date.now(), BOT_PROFILE_VERSION).run();
    }
  } catch (e) {
    console.warn('bot profile sync failed:', e);
  }
}

export async function handleTelegramWebhook(request: Request, env: Env): Promise<Response> {
  if (!(await isTelegramRequestAuthentic(request, env))) {
    return new Response('Forbidden', { status: 403 });
  }
  const token = env.BOT_TOKEN;
  const webappUrl = webappUrlOf(env);

  try {
    const update = (await request.json()) as any;
    // A retried update (slow answer, network error) is processed only once
    if (!(await claimTelegramUpdate(env.DB, 'customer', update?.update_id))) return new Response('OK');
    await syncBotProfiles(env);

    // 1. Inline callback queries. The bot keeps no conversation state, so an old button can only
    //    point at static info; anything unknown gets a clear "stale" notice instead of silence.
    if (update.callback_query) {
      const cb = update.callback_query;
      const chatId = cb.message?.chat?.id;
      const data = String(cb.data || '');
      if (isSharedChat(cb.message?.chat)) {
        await answerCallback(token, cb.id, PRIVATE_ONLY_TEXT, true);
        return new Response('OK');
      }
      const ratingMatch = RATING_CALLBACK_RE.exec(data);
      if (ratingMatch) {
        await handleRatingCallback(env, cb, ratingMatch);
        return new Response('OK');
      }
      const notReceivedMatch = NOT_RECEIVED_RE.exec(data);
      if (notReceivedMatch) {
        await handleNotReceivedCallback(env, cb, notReceivedMatch[1]);
        return new Response('OK');
      }
      const known = ['cb_branches', 'cb_contact', 'cb_status'].includes(data);
      await answerCallback(token, cb.id, known ? undefined : STALE_BUTTON_TEXT, !known);

      if (chatId && known) {
        const support = await loadSupport(env);
        if (data === 'cb_branches') {
          await deliverTelegram(env, 'customer', chatId, await branchesText(env, support), {
            inline_keyboard: [[{ text: '🍔 Buyurtma berish', web_app: { url: webappUrl } }]],
          });
        } else if (data === 'cb_contact') {
          await deliverTelegram(env, 'customer', chatId, contactText(support), {
            inline_keyboard: [...supportRow(support), [{ text: '🍔 Buyurtma berish', web_app: { url: webappUrl } }]],
          });
        } else if (data === 'cb_status') {
          await sendOrderStatus(token, chatId, env, webappUrl);
        }
      }
      return new Response('OK');
    }

    const message = update.message;
    if (!message?.chat || isSharedChat(message.chat)) return new Response('OK');

    const chatId: number = message.chat.id;
    const firstName = escapeHtml(message.from?.first_name || 'Xaridor');

    // Users whose Telegram account is already linked to a phone don't need the "share phone" button.
    const linkedUser = await env.DB.prepare('SELECT 1 AS ok FROM users WHERE telegram_id = ? LIMIT 1').bind(chatId).first<any>();
    const mainReplyKeyboard = customerKeyboard(Boolean(linkedUser));

    // 2. Phone number shared via request_contact: links Telegram account <-> phone.
    //    Only the user's OWN contact is accepted (Telegram guarantees contact.user_id).
    if (message.contact) {
      const phone = ownContactPhone(message);
      if (!phone) {
        await deliverTelegram(env, 'customer', chatId, "⚠️ Iltimos, faqat o'zingizning raqamingizni tugma orqali ulashing.", mainReplyKeyboard);
        return new Response('OK');
      }
      const existing = await env.DB.prepare('SELECT id FROM users WHERE phone = ?').bind(phone).first<any>();
      if (existing) {
        await env.DB.prepare('UPDATE users SET telegram_id = ? WHERE id = ?').bind(chatId, existing.id).run();
      } else {
        await env.DB.prepare(
          'INSERT INTO users (id, phone, name, telegram_id, coins, token, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
          .bind(`u_${randomToken(9)}`, phone, String(message.from?.first_name || 'Mijoz').slice(0, 50), chatId, welcomeCoins(env), `unused_${randomToken(24)}`, Date.now())
          .run();
      }
      // A Telegram account that belongs to a blocked customer blocks every number linked to it, BEFORE the old
      // links are cleared (otherwise changing the number A -> B -> C would drop the block).
      try {
        const tgBlocked = await env.DB.prepare('SELECT 1 AS ok FROM blocked_customers WHERE telegram_id = ? LIMIT 1').bind(chatId).first();
        if (tgBlocked) {
          await env.DB
            .prepare("INSERT OR IGNORE INTO blocked_customers (phone, user_id, telegram_id, blocked_at, blocked_by) SELECT phone, id, telegram_id, ?, 'telegram' FROM users WHERE telegram_id = ?")
            .bind(Date.now(), chatId)
            .run();
        }
        // A blocked number remembers the Telegram account that was linked to it (never replaces a stored one)
        await env.DB.prepare('UPDATE blocked_customers SET telegram_id = ? WHERE phone = ? AND telegram_id IS NULL').bind(chatId, phone).run();
      } catch (e) {
        console.error('Telegram block sync failed:', e);
      }
      // A Telegram account can only be linked to one phone
      await env.DB.prepare('UPDATE users SET telegram_id = NULL WHERE telegram_id = ? AND phone != ?').bind(chatId, phone).run();
      await deliverTelegram(
        env,
        'customer',
        chatId,
        `✅ Tayyor! Raqamingiz ulandi: <b>${escapeHtml(phone)}</b>\n\nEndi <b>"🍔 Buyurtma berish"</b>ni bosing. Ilovaga kirish kodi shu chatga keladi.`,
        customerKeyboard(true),
      );
      await deliverTelegram(env, 'customer', chatId, '👇 Menyuni ochish uchun bosing:', { inline_keyboard: [[{ text: '🍔 Buyurtma berish', web_app: { url: webappUrl } }]] });
      return new Response('OK');
    }

    // 3. Mini App data returned back into chat
    if (message.web_app_data) {
      try {
        const received = JSON.parse(message.web_app_data.data);
        const receipt =
          `✅ <b>Buyurtmangiz qabul qilindi!</b>\n\n` +
          `🆔 <b>Buyurtma:</b> #${escapeHtml(received.orderId)}\n` +
          `💵 <b>Jami to'lov:</b> ${formatSum(Number(received.total || 0))} so'm\n` +
          `🛵 <b>Yetkazish:</b> ${received.deliveryType === 'delivery' ? 'Kuryer orqali' : 'Restorandan olib ketish'}\n` +
          `💳 <b>To'lov turi:</b> ${escapeHtml(String(received.payment || '').toUpperCase())}\n\n` +
          `<i>Buyurtmangiz oshxonaga yuborildi va tayyorlanmoqda!</i> 😋`;
        await deliverTelegram(env, 'customer', chatId, receipt, {
          inline_keyboard: [[{ text: '📦 Buyurtmani kuzatish', web_app: { url: `${webappUrl}?tab=orders${/^JG-[A-Z0-9]{8,24}$/.test(String(received.orderId)) ? `&order=${received.orderId}` : ''}` } }]],
        });
        return new Response('OK');
      } catch {}
    }

    const text = String(message.text || '').trim();

    // 4. Media (music, files, photos, stickers...) is not processed here: point to the operator.
    const isMedia = Boolean(
      message.audio || message.voice || message.document || message.video || message.video_note || message.photo || message.sticker,
    );
    if (isMedia) {
      const support = await loadSupport(env);
      await deliverTelegram(
        env,
        'customer',
        chatId,
        `Bu yerda fayl va rasmlar qabul qilinmaydi. Buyurtma uchun pastdagi tugmani bosing, savol bo'lsa: ☎️ ${escapeHtml(support.phone)}`,
        { inline_keyboard: [...supportRow(support), [{ text: '🍔 Buyurtma berish', web_app: { url: webappUrl } }]] },
      );
      return new Response('OK');
    }

    // 5. A reply to the "leave a comment" prompt
    const reply = message.reply_to_message;
    const prompt = reply?.from?.is_bot ? COMMENT_PROMPT_RE.exec(String(reply.text || '')) : null;
    if (prompt && text && !text.startsWith('/') && !MENU_TEXTS.includes(text)) {
      await handleRatingComment(env, message, prompt[1], text);
      return new Response('OK');
    }

    if (text.startsWith('/start')) {
      const welcomeText = linkedUser
        ? `Assalomu alaykum, <b>${firstName}</b>! 👋\n` +
          `JanGO – Buvayda bo'ylab ~30 daqiqada yetkazib berish.\n` +
          `Buyurtma uchun <b>"🍔 Buyurtma berish"</b>ni bosing 👇`
        : `Assalomu alaykum, <b>${firstName}</b>! 👋\n` +
          `JanGO – Buvayda bo'ylab ~30 daqiqada yetkazib berish.\n` +
          `Boshlash uchun pastdagi <b>"📱 Telefon raqamni ulashish"</b> tugmasini bosing 👇`;
      await deliverTelegram(env, 'customer', chatId, welcomeText, mainReplyKeyboard);
      if (linkedUser) await deliverTelegram(env, 'customer', chatId, '👇 Menyuni ochish uchun bosing:', { inline_keyboard: [[{ text: '🍔 Buyurtma berish', web_app: { url: webappUrl } }]] });
      return new Response('OK');
    }

    if (text.startsWith('/menu')) {
      await deliverTelegram(env, 'customer', chatId, 'Taom tanlash uchun <b>"🍔 Buyurtma berish"</b>ni bosing 👇', mainReplyKeyboard);
      if (linkedUser) await deliverTelegram(env, 'customer', chatId, '👇 Menyuni ochish uchun bosing:', { inline_keyboard: [[{ text: '🍔 Buyurtma berish', web_app: { url: webappUrl } }]] });
      return new Response('OK');
    }

    if (text.startsWith('/status')) {
      await sendOrderStatus(token, chatId, env, webappUrl);
      return new Response('OK');
    }

    if (text.startsWith('/aloqa') || text.startsWith('/contact') || text.startsWith('/filiallar')) {
      const support = await loadSupport(env);
      await deliverTelegram(env, 'customer', chatId, contactText(support), {
        inline_keyboard: [...supportRow(support), [{ text: '📍 Restoranlar', callback_data: 'cb_branches' }]],
      });
      return new Response('OK');
    }

    if (text.startsWith('/yordam') || text.startsWith('/help')) {
      const helpMsg =
        `ℹ️ <b>Buyruqlar</b>\n\n` +
        `/start – Bosh menyu\n` +
        `/menu – Taomlar menyusi\n` +
        `/status – Oxirgi buyurtma holati\n` +
        `/aloqa – Aloqa va restoranlar\n` +
        `/yordam – Yordam\n\n` +
        `Buyurtma uchun pastdagi <b>"🍔 Buyurtma berish"</b> tugmasini bosing.`;
      await deliverTelegram(env, 'customer', chatId, helpMsg, mainReplyKeyboard);
      return new Response('OK');
    }

    // Reply-keyboard buttons (plain text) -> open the app through an inline web_app button
    const btnText = text.trim();
    if (btnText === '🍔 Buyurtma berish' || btnText === 'Buyurtma berish') {
      await deliverTelegram(
        env,
        'customer',
        chatId,
        linkedUser
          ? '👇 Menyuni ochish uchun bosing:'
          : "Menyuni ochish uchun bosing 👇\nBuyurtma berish uchun avval pastdagi \"📱 Telefon raqamni ulashish\" tugmasi orqali raqamingizni ulang.",
        { inline_keyboard: [[{ text: '🍔 Buyurtma berish', web_app: { url: webappUrl } }]] },
      );
      return new Response('OK');
    }
    if (btnText === '📦 Buyurtmalarim') {
      await sendOrderStatus(token, chatId, env, webappUrl);
      return new Response('OK');
    }
    if (btnText === '🎁 Aksiyalar') {
      await deliverTelegram(env, 'customer', chatId, '🎁 Aksiya va chegirmalar ilovada 👇', {
        inline_keyboard: [[{ text: '🎁 Aksiyalarni ko\'rish', web_app: { url: webappUrl } }]],
      });
      return new Response('OK');
    }

    // Free text / unknown command: the bot has no half-finished dialogs to resume, so it
    // simply explains what it can do (never stays silent).
    await deliverTelegram(
      env,
      'customer',
      chatId,
      (linkedUser
        ? `Buyurtma berish uchun pastdagi <b>"🍔 Buyurtma berish"</b>ni bosing 👇`
        : `Avval pastdagi <b>"📱 Telefon raqamni ulashish"</b> tugmasini bosing, so'ng <b>"🍔 Buyurtma berish"</b>ni oching 👇`) +
        `\n\nBuyurtma holati: /status · Aloqa: /aloqa · Yordam: /yordam`,
      mainReplyKeyboard,
    );
    return new Response('OK');
  } catch (err) {
    console.error('Customer bot webhook error:', err);
    return new Response('OK', { status: 200 });
  }
}

async function sendOrderStatus(_token: string | undefined, chatId: number, env: Env, webappUrl: string) {
  try {
    const dbUser = await env.DB.prepare('SELECT phone FROM users WHERE telegram_id = ?').bind(chatId).first<any>();
    let order: any = null;
    if (dbUser?.phone) {
      order = await env.DB.prepare(
        `SELECT id, status, total, address, eta, delivery_type FROM orders WHERE (customer_phone = ? OR phone = ?) AND ${CUSTOMER_VISIBLE_SQL} ORDER BY created_at DESC LIMIT 1`,
      )
        .bind(dbUser.phone, dbUser.phone)
        .first();
    }

    if (order) {
      // The owner's order on the way: the code again, so it can be found without scrolling back
      const codeText = order.status === 'delivering' ? await deliveryCodeText(env, order.id).catch(() => '') : '';
      const text =
        `📦 <b>Buyurtma holati:</b> #${escapeHtml(order.id)}\n\n` +
        `🔄 <b>Holat:</b> ${order.delivery_type === 'pickup' && order.status === 'completed' ? 'Olib ketildi ✅' : STATUS_LABELS[order.status] || escapeHtml(order.status)}\n` +
        `💵 <b>Summa:</b> ${formatSum(Number(order.total || 0))} so'm\n` +
        `📍 <b>Manzil:</b> ${escapeHtml(order.address || 'Buvayda markaz')}\n` +
        `⏱ <b>${order.delivery_type === 'pickup' ? 'Taxminiy tayyor bo\'lish' : 'Taxminiy yetkazish'}:</b> ${escapeHtml(order.eta || '30 daqiqa')}\n\n` +
        `<i>Buyurtma holatini ilovada kuzatishingiz mumkin:</i>` +
        codeText;
      await deliverTelegram(env, 'customer', chatId, text, {
        inline_keyboard: [[{ text: '🛵 Buyurtmani kuzatish', web_app: { url: `${webappUrl}?tab=orders&order=${encodeURIComponent(order.id)}` } }]],
      });
    } else {
      const hint = dbUser?.phone
        ? "Hozircha buyurtmangiz yo'q. Yangi buyurtma berish uchun menyuni oching:"
        : "Buyurtmalaringizni ko'rish uchun avval /start bosib, raqamingizni ulashing.";
      await deliverTelegram(env, 'customer', chatId, hint, {
        inline_keyboard: [[{ text: '🍔 Menyuni ochish', web_app: { url: webappUrl } }]],
      });
    }
  } catch {
    await deliverTelegram(env, 'customer', chatId, 'Buyurtma holatini olishda xatolik yuz berdi. Iltimos, ilovani ochib tekshiring.');
  }
}

// -------------------------------------------------------------------------
// STAFF BOT
// -------------------------------------------------------------------------

interface StaffLink {
  chat_id: number;
  staff_id: string;
  role: 'admin' | 'restaurant' | 'courier';
  branch_id: string | null;
}

/** Linked chat whose staff account still exists and is active. */
async function getStaffLink(env: Env, chatId: number): Promise<StaffLink | null> {
  const row = await env.DB.prepare(
    `SELECT l.chat_id, l.staff_id, s.role, s.branch_id
       FROM staff_bot_links l JOIN staff_accounts s ON s.id = l.staff_id
      WHERE l.chat_id = ? AND s.is_active = 1`,
  )
    .bind(chatId)
    .first<any>();
  return row ? { chat_id: row.chat_id, staff_id: row.staff_id, role: row.role, branch_id: row.branch_id ?? null } : null;
}


function portalButtons(webappUrl: string) {
  return {
    restaurant: { text: '👨‍🍳 Oshxona', web_app: { url: `${webappUrl}?portal=restaurant` } },
    courier: { text: '🛵 Kuryer', web_app: { url: `${webappUrl}?portal=courier` } },
    admin: { text: '👑 Admin panel', web_app: { url: `${webappUrl}?portal=admin` } },
  };
}

/** Portal buttons a role actually uses (admin sees all). */
function portalRowFor(role: string, webappUrl: string) {
  const p = portalButtons(webappUrl);
  if (role === 'courier') return [p.courier];
  if (role === 'restaurant') return [p.restaurant];
  return [p.restaurant, p.courier];
}

/** Reply keyboard built per role: kitchen staff see Oshxona, couriers see Kuryer, admins see everything. */
function staffKeyboard(role: string, webappUrl: string) {
  const p = portalButtons(webappUrl);
  const keyboard: any[][] =
    role === 'admin'
      ? [[p.restaurant, p.courier], [p.admin], [{ text: '📦 Faol buyurtmalar' }, { text: '📊 Statistika' }]]
      : [[role === 'courier' ? p.courier : p.restaurant], [{ text: '📦 Faol buyurtmalar' }]];
  return {
    keyboard,
    resize_keyboard: true,
    is_persistent: true,
    input_field_placeholder: "Bo'limni tanlang",
  };
}

const ORDER_FLOW = ['received', 'cooking', 'ready', 'delivering', 'completed'];

const STAFF_STATUS_TEXT: Record<string, string> = {
  received: '🆕 Yangi',
  cooking: '🍳 Tayyorlanmoqda',
  ready: '📦 Tayyor, kuryer kutilmoqda',
  delivering: "🛵 Kuryer yo'lda",
  completed: '✅ Yetkazildi',
  cancelled: '❌ Bekor qilindi',
};

function parseItems(order: any): any[] {
  if (Array.isArray(order?.items)) return order.items;
  try {
    const parsed = JSON.parse(order?.items_json || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** "\n🗺 <a>…</a>" line for an order with coordinates, else ''. */
function mapLinkHtml(order: any): string {
  const la = order.lat ?? order.delivery_lat;
  const lo = order.lng ?? order.delivery_lng;
  if (la == null || lo == null) return '';
  const geoLa = Number(la);
  const geoLo = Number(lo);
  if (!Number.isFinite(geoLa) || !Number.isFinite(geoLo)) return '';
  return `\n🗺 <a href="https://yandex.uz/maps/?pt=${geoLo},${geoLa}&amp;z=17&amp;l=map">Xaritada ochish</a>`;
}

/** One order as an HTML card (all user data escaped). */
function orderCardText(order: any): string {
  const items = parseItems(order)
    .map((i: any) => `• ${Number(i.quantity) || 1}x ${escapeHtml(i.product?.titleUz || i.title || 'Taom')}`)
    .join('\n');
  const status = String(order.status || 'received');
  const mapLink = mapLinkHtml(order);
  const title = status === 'received' ? `🚨 <b>YANGI BUYURTMA #${escapeHtml(order.id)}</b>` : `🔔 <b>Buyurtma #${escapeHtml(order.id)}</b>`;
  return (
    `${title}\n` +
    `Holat: <b>${STAFF_STATUS_TEXT[status] || escapeHtml(status)}</b>\n\n` +
    (items ? `${items}\n\n` : '') +
    `👤 Mijoz: <b>${escapeHtml(order.customerName || 'Mijoz')}</b>\n` +
    `📞 Tel: ${escapeHtml(order.customerPhone || order.phone || '-')}\n` +
    `📍 Manzil: <b>${escapeHtml(order.address || 'Buvayda tumani')}</b>${mapLink}\n` +
    `💳 To'lov: ${escapeHtml(String(order.paymentMethod || 'cash').toUpperCase())}\n` +
    `💵 Jami: <b>${formatSum(Number(order.total || 0))} so'm</b>` +
    (order.note ? `\n📝 Izoh: <i>${escapeHtml(order.note)}</i>` : '')
  );
}

export async function handleStaffTelegramWebhook(request: Request, env: Env): Promise<Response> {
  if (!(await isTelegramRequestAuthentic(request, env))) {
    return new Response('Forbidden', { status: 403 });
  }
  const token = env.STAFF_BOT_TOKEN;
  const webappUrl = webappUrlOf(env);

  try {
    const update = (await request.json()) as any;
    if (!(await claimTelegramUpdate(env.DB, 'staff', update?.update_id))) return new Response('OK');

    const linkPrompt =
      `🔐 <b>JanGO xodimlar boti</b>\n\n` +
      `Bu bot faqat ro'yxatdan o'tgan xodimlar uchun. Kirish uchun pastdagi tugma orqali telefon raqamingizni ulashing.\n` +
      `Raqam admin paneldagi xodim profilingizdagi raqam bilan mos kelishi kerak.`;

    // 1. Inline callbacks (order status buttons)
    if (update.callback_query) {
      const cb = update.callback_query;
      const chatId = cb.message?.chat?.id;
      const data = String(cb.data || '');
      if (!chatId) {
        await answerCallback(token, cb.id);
        return new Response('OK');
      }
      // Only the linked person in their own chat may press staff buttons
      if (isSharedChat(cb.message.chat) || String(cb.from?.id) !== String(chatId)) {
        await answerCallback(token, cb.id, PRIVATE_ONLY_TEXT, true);
        return new Response('OK');
      }

      const link = await getStaffLink(env, chatId);
      if (!link) {
        await answerCallback(token, cb.id, "Ruxsat yo'q");
        await deliverTelegram(env, 'staff', chatId, linkPrompt, contactKeyboard('📱 Raqamni ulashish'));
        return new Response('OK');
      }
      if (data.startsWith('staff_status|')) {
        // Every press gets exactly one answerCallbackQuery (stops the spinner). Only the press
        // that really changes the row sends notifications / moves coins (applyOrderTransition).
        const [, orderId, nextStatus] = data.split('|');
        const allowed = STAFF_STATUS_PERMISSIONS[link.role] || [];
        if (!orderId || !allowed.includes(nextStatus)) {
          await answerCallback(token, cb.id, "⛔ Bu holatni o'zgartirishga ruxsatingiz yo'q.", true);
          return new Response('OK');
        }
        const label = STAFF_STATUS_TEXT[nextStatus] || nextStatus;
        // Same function as the HTTP API: rules + one conditional UPDATE
        const r = await performStaffTransition(
          env.DB,
          { role: link.role, branchId: link.branch_id, staffId: link.staff_id },
          orderId,
          nextStatus,
          { loyalty: isLoyaltyEnabled(env), ...(nextStatus === 'cancelled' ? { cancelBy: link.role } : {}) },
        );
        if (!r.ok) {
          if (r.code?.startsWith('DELIVERY_CODE_')) {
            // The order is still the courier's to finish: the buttons stay
            if (r.code === 'DELIVERY_CODE_REQUIRED') {
              await answerCallback(token, cb.id, "Mijozdan kodni so'rang");
              await sendCodePrompt(env, chatId, orderId);
            } else {
              await answerCallback(token, cb.id, `⛔ ${r.error}`, true);
              if (r.event) await notifyDeliveryCodeEvent(env, r.order, r.event).catch(e => console.error('Delivery code notify error:', e));
              if (r.code === 'DELIVERY_CODE_SENT') await sendCodePrompt(env, chatId, orderId);
            }
            return new Response('OK');
          }
          if (r.status === 404) {
            await answerCallback(token, cb.id, 'Buyurtma topilmadi (o\'chirilgan bo\'lishi mumkin).', true);
            await setMessageButtons(token, cb.message, withoutOrderButtons(cb.message, orderId));
            return new Response('OK');
          }
          await answerCallback(token, cb.id, `⛔ ${r.error}`, true);
          const cur = await env.DB.prepare('SELECT status FROM orders WHERE id = ?').bind(orderId).first<any>();
          // Final orders, or an order another courier took: this message has nothing left to press
          if (cur && (['completed', 'cancelled'].includes(cur.status) || r.status === 409)) {
            await setMessageButtons(token, cb.message, withoutOrderButtons(cb.message, orderId, cur.status));
          }
          return new Response('OK');
        }
        if (r.alreadyApplied) {
          await answerCallback(token, cb.id, `Bu buyurtma allaqachon: ${label}`);
          await setMessageButtons(token, cb.message, withoutOrderButtons(cb.message, orderId, nextStatus));
          return new Response('OK');
        }
        await answerCallback(token, cb.id, `✅ #${orderId}: ${label}`);
        await setMessageButtons(token, cb.message, withoutOrderButtons(cb.message, orderId, nextStatus));
        await notifyOrderStatus(env, r.order, nextStatus).catch(e => console.error('Customer status notify error:', e));
        if (nextStatus === 'ready') await notifyCouriersOrderReady(env, orderId).catch(e => console.error('Courier ready notify error:', e));
        if (link.role === 'courier' && nextStatus === 'cancelled') {
          await notifyAdminsAboutOrder(env, orderId, 'courier_cancelled').catch(e => console.error('Courier cancel alert error:', e));
        }
        return new Response('OK');
      }

      if (data === 'staff_refresh_orders') {
        await answerCallback(token, cb.id, 'Yangilandi');
        await sendActiveOrdersToStaff(token, chatId, env, webappUrl, link);
        return new Response('OK');
      }
      await answerCallback(token, cb.id, STALE_BUTTON_TEXT, true);
      return new Response('OK');
    }

    const message = update.message;
    if (!message?.chat || isSharedChat(message.chat)) return new Response('OK');
    const chatId: number = message.chat.id;
    const firstName = escapeHtml(message.from?.first_name || 'Xodim');
    const text = String(message.text || '').trim();
    const lowerText = text.toLowerCase();

    // 2. Linking: staff shares their own phone number, matched against staff_accounts.phone
    if (message.contact) {
      const phone = ownContactPhone(message);
      if (!phone) {
        await deliverTelegram(env, 'staff', chatId, "⚠️ Faqat o'zingizning raqamingizni tugma orqali ulashing.", contactKeyboard('📱 Raqamni ulashish'));
        return new Response('OK');
      }
      const { results } = await env.DB.prepare(
        'SELECT id, role, branch_id, phone, name FROM staff_accounts WHERE is_active = 1',
      ).all<any>();
      const staff = (results || []).find(s => normalizePhone(s.phone) === phone);
      if (!staff) {
        await deliverTelegram(
          env,
          'staff',
          chatId,
          "⛔ Bu raqam faol xodimlar ro'yxatida topilmadi. Admin sizning profilingizga shu raqamni kiritishi kerak.",
        );
        return new Response('OK');
      }
      await env.DB.prepare(
        'INSERT OR REPLACE INTO staff_bot_links (chat_id, staff_id, role, branch_id, linked_at) VALUES (?, ?, ?, ?, ?)',
      )
        .bind(chatId, staff.id, staff.role, staff.branch_id ?? null, Date.now())
        .run();
      await deliverTelegram(
        env,
        'staff',
        chatId,
        `✅ <b>${escapeHtml(staff.name)}</b>, hisobingiz ulandi!\nYangi buyurtmalar shu yerga keladi.`,
        staffKeyboard(staff.role, webappUrl),
      );
      return new Response('OK');
    }

    const link = await getStaffLink(env, chatId);
    if (!link) {
      await deliverTelegram(env, 'staff', chatId, linkPrompt, contactKeyboard('📱 Raqamni ulashish'));
      return new Response('OK');
    }
    const staffReplyKeyboard = staffKeyboard(link.role, webappUrl);

    // A courier's reply to the delivery code prompt
    if (link.role === 'courier') {
      const repliedTo = message.reply_to_message;
      const codePrompt = repliedTo?.from?.is_bot ? CODE_PROMPT_RE.exec(String(repliedTo.text || '')) : null;
      const isMenu = lowerText.includes('faol buyurtmalar') || lowerText.includes('statistika');
      if (codePrompt && text && !text.startsWith('/') && !isMenu) {
        await handleDeliveryCodeReply(env, link, chatId, codePrompt[1], text, staffReplyKeyboard);
        return new Response('OK');
      }
      if (/^\d{4}$/.test(text)) {
        await deliverTelegram(env, 'staff', chatId, 'Kodni yozish uchun buyurtmadagi "✅ Yetkazildi" tugmasini bosing va chiqqan xabarga javob qiling.', staffReplyKeyboard);
        return new Response('OK');
      }
    }

    if (text.startsWith('/start')) {
      const roleLine: Record<string, string> = {
        admin: '👑 Siz <b>admin</b> sifatida ulangansiz.',
        restaurant: '👨‍🍳 Siz <b>oshxona</b> xodimi sifatida ulangansiz.',
        courier: '🛵 Siz <b>kuryer</b> sifatida ulangansiz.',
      };
      const welcome =
        `🔐 <b>Xush kelibsiz, ${firstName}!</b>\n` +
        `${roleLine[link.role] || ''}\n` +
        `Yangi buyurtmalar shu yerga keladi. Bo'limlar pastda 👇`;
      await deliverTelegram(env, 'staff', chatId, welcome, staffReplyKeyboard);
      return new Response('OK');
    }

    if (text.startsWith('/oshxona')) {
      await deliverTelegram(env, 'staff', chatId, '👨‍🍳 <b>Oshxona (KDS)</b> panelini ochish:', {
        inline_keyboard: [[{ text: '👨‍🍳 Oshxonani ochish', web_app: { url: `${webappUrl}?portal=restaurant` } }]],
      });
      return new Response('OK');
    }

    if (text.startsWith('/kuryer')) {
      await deliverTelegram(env, 'staff', chatId, '🛵 <b>Kuryer</b> panelini ochish:', {
        inline_keyboard: [[{ text: '🛵 Kuryer panelini ochish', web_app: { url: `${webappUrl}?portal=courier` } }]],
      });
      return new Response('OK');
    }

    if (text.startsWith('/admin')) {
      await deliverTelegram(env, 'staff', chatId, '👑 <b>Admin panel</b>:', {
        inline_keyboard: [[{ text: '👑 Admin panelni ochish', web_app: { url: `${webappUrl}?portal=admin` } }]],
      });
      return new Response('OK');
    }

    if (text.startsWith('/buyurtmalar') || lowerText.includes('faol buyurtmalar')) {
      await sendActiveOrdersToStaff(token, chatId, env, webappUrl, link);
      return new Response('OK');
    }

    if (text.startsWith('/statistika') || lowerText.includes('statistika')) {
      if (link.role !== 'admin') {
        await deliverTelegram(env, 'staff', chatId, '⛔ Statistika faqat admin uchun.', staffReplyKeyboard);
        return new Response('OK');
      }
      const stats = await env.DB.prepare(
        "SELECT COUNT(*) as totalCount, SUM(CASE WHEN status != 'cancelled' THEN total ELSE 0 END) as revenue, SUM(CASE WHEN status IN ('received','cooking','ready','delivering') THEN 1 ELSE 0 END) as activeCount FROM orders",
      ).first<any>();
      const msg =
        `📊 <b>JanGO Buvayda – statistika</b>\n\n` +
        `📦 Jami buyurtmalar: <b>${stats?.totalCount || 0} ta</b>\n` +
        `🔥 Hozir faol: <b>${stats?.activeCount || 0} ta</b>\n` +
        `💵 Umumiy tushum: <b>${formatSum(Number(stats?.revenue || 0))} so'm</b>`;
      await deliverTelegram(env, 'staff', chatId, msg, staffReplyKeyboard);
      return new Response('OK');
    }

    await deliverTelegram(
      env,
      'staff',
      chatId,
      link.role === 'admin'
        ? `Bo'limni pastdagi menyudan tanlang 👇\nYoki /buyurtmalar va /statistika buyruqlaridan foydalaning.`
        : `Bo'limni pastdagi menyudan tanlang 👇\nYoki /buyurtmalar buyrug'idan foydalaning.`,
      staffReplyKeyboard,
    );
    return new Response('OK');
  } catch (err) {
    console.error('Staff bot webhook error:', err);
    return new Response('OK', { status: 200 });
  }
}

// -------------------------------------------------------------------------
// DELIVERY CODE (staff bot)
// -------------------------------------------------------------------------

async function sendCodePrompt(env: Env, chatId: number, orderId: string) {
  await deliverTelegram(
    env,
    'staff',
    chatId,
    `Yetkazish kodi: buyurtma #${orderId}\n\nMijozdan 4 xonali kodni so'rang va shu xabarga javob qilib yozing. Mijoz kodni bot xabarida yoki ilovadagi buyurtma sahifasida ko'radi.`,
    { force_reply: true, input_field_placeholder: '4 xonali kod' },
  );
}

/** The courier typed a code: same rules and limits as the HTTP API. The text is never echoed back. */
async function handleDeliveryCodeReply(env: Env, link: StaffLink, chatId: number, orderId: string, text: string, keyboard: unknown) {
  const say = (reply: string, markup: unknown = keyboard) => deliverTelegram(env, 'staff', chatId, reply, markup);
  const r = await performStaffTransition(env.DB, { role: link.role, branchId: link.branch_id, staffId: link.staff_id }, orderId, 'completed', {
    loyalty: isLoyaltyEnabled(env),
    deliveryCode: text,
  });
  if (r.ok) {
    if (r.alreadyApplied) {
      await say('Bu buyurtma allaqachon yetkazilgan.');
      return;
    }
    await say(`✅ #${orderId}: Yetkazildi`);
    await notifyOrderStatus(env, r.order, 'completed').catch(e => console.error('Customer status notify error:', e));
    return;
  }
  const retry = ['DELIVERY_CODE_WRONG', 'DELIVERY_CODE_FORMAT', 'DELIVERY_CODE_SENT'].includes(r.code || '');
  await say(`⛔ ${r.error}`, retry ? null : keyboard);
  if (r.event) await notifyDeliveryCodeEvent(env, r.order, r.event).catch(e => console.error('Delivery code notify error:', e));
  if (retry) await sendCodePrompt(env, chatId, orderId);
}

/**
 * Status buttons a role may press for an order, only for steps after the current status.
 * Final authorization is still done by STAFF_STATUS_PERMISSIONS when the button is pressed.
 */
function statusButtonsFor(role: string, orderId: string, currentStatus = 'received', deliveryType = 'delivery') {
  const pickup = deliveryType === 'pickup';
  const id = orderId;
  const all: Record<string, { text: string; callback_data: string }> = {
    cooking: { text: '🍳 Tayyorlash', callback_data: `staff_status|${id}|cooking` },
    ready: { text: '📦 Tayyor', callback_data: `staff_status|${id}|ready` },
    delivering: { text: role === 'courier' ? '🛵 Olish' : "🛵 Yo'lda", callback_data: `staff_status|${id}|delivering` },
    completed: { text: pickup ? '✅ Olib ketildi' : '✅ Yetkazildi', callback_data: `staff_status|${id}|completed` },
  };
  const currentIndex = ORDER_FLOW.indexOf(currentStatus);
  if (currentIndex === -1) return [];
  return (STAFF_STATUS_PERMISSIONS[role] || [])
    // Kitchen can only finish pickup orders (checked by the API); the bot shows the delivery flow.
    .filter(s => {
      if (!all[s] || ORDER_FLOW.indexOf(s) <= currentIndex) return false;
      // Pickup never goes to a courier; the kitchen hands it over itself
      if (pickup && s === 'delivering') return false;
      if (pickup && s === 'completed' && role === 'courier') return false;
      // A courier takes a ready order (nothing earlier) and finishes it once delivering
      if (role === 'courier' && s === 'delivering' && currentStatus !== 'ready') return false;
      if (role === 'courier' && s === 'completed' && currentStatus !== 'delivering') return false;
      if (!pickup && s === 'completed' && role === 'restaurant') return false;
      return true;
    })
    .map(s => all[s]);
}

/**
 * The message's keyboard without the status buttons of `orderId` that no longer make sense
 * (all of them when the status is unknown or final). Buttons of other orders stay.
 */
function withoutOrderButtons(message: any, orderId: string, status?: string): any[][] {
  const rows: any[][] = message?.reply_markup?.inline_keyboard || [];
  const final = !status || status === 'completed' || status === 'cancelled';
  const current = status ? ORDER_FLOW.indexOf(status) : -1;
  const prefix = `staff_status|${orderId}|`;
  return rows
    .map(row =>
      row.filter(b => {
        const d = String(b?.callback_data || '');
        if (!d.startsWith(prefix)) return true;
        if (final) return false;
        return ORDER_FLOW.indexOf(d.slice(prefix.length)) > current;
      }),
    )
    .filter(row => row.length > 0);
}

function orderCardKeyboard(role: string, order: any, webappUrl: string) {
  const buttons = statusButtonsFor(role, String(order.id), String(order.status || 'received'), String(order.deliveryType || 'delivery'));
  const rows: any[][] = [];
  for (let i = 0; i < buttons.length; i += 2) rows.push(buttons.slice(i, i + 2));
  rows.push(portalRowFor(role, webappUrl));
  return rows;
}

/** All active orders in ONE message; each order gets its own row of status buttons. */
async function sendActiveOrdersToStaff(
  _token: string | undefined,
  chatId: number,
  env: Env,
  webappUrl: string,
  link: StaffLink,
) {
  const branchFilter = link.role === 'restaurant' && link.branch_id;
  const stmt = link.role === 'courier'
    ? env.DB.prepare(
        "SELECT id, status, total, address, customer_name as customerName, customer_phone as customerPhone, delivery_type as deliveryType, delivery_lat as lat, delivery_lng as lng FROM orders WHERE COALESCE(delivery_type, 'delivery') != 'pickup' AND (status IN ('cooking', 'ready') OR (status = 'delivering' AND (courier_id = ? OR courier_id IS NULL OR courier_id = ''))) ORDER BY created_at DESC LIMIT 8",
      ).bind(link.staff_id)
    : branchFilter
    ? env.DB.prepare(
        "SELECT id, status, total, address, customer_name as customerName, customer_phone as customerPhone, delivery_type as deliveryType, delivery_lat as lat, delivery_lng as lng FROM orders WHERE status NOT IN ('completed', 'cancelled') AND (branch_id = ? OR branch_id IS NULL) ORDER BY created_at DESC LIMIT 8",
      ).bind(link.branch_id)
    : env.DB.prepare(
        "SELECT id, status, total, address, customer_name as customerName, customer_phone as customerPhone, delivery_type as deliveryType, delivery_lat as lat, delivery_lng as lng FROM orders WHERE status NOT IN ('completed', 'cancelled') ORDER BY created_at DESC LIMIT 8",
      );
  const { results } = await stmt.all<any>();
  const orders = results || [];

  const refreshRow = [{ text: '🔄 Yangilash', callback_data: 'staff_refresh_orders' }];
  let text: string;
  const inline_keyboard: any[][] = [];

  if (orders.length === 0) {
    text = "✅ Hozircha faol buyurtmalar yo'q.";
    inline_keyboard.push(refreshRow);
  } else {
    text =
      `📋 <b>Faol buyurtmalar (${orders.length})</b>\n\n` +
      orders
        .map(
          (o: any) =>
            `<b>#${escapeHtml(o.id)}</b> · ${STAFF_STATUS_TEXT[o.status] || escapeHtml(o.status)}\n` +
            `👤 ${escapeHtml(o.customerName || 'Mijoz')} · ${escapeHtml(o.customerPhone || '-')}\n` +
            `📍 ${escapeHtml(o.address || 'Buvayda tumani')}${mapLinkHtml(o)}\n` +
            `💵 ${formatSum(Number(o.total || 0))} so'm`,
        )
        .join('\n\n');
    for (const o of orders) {
      const buttons = statusButtonsFor(link.role, String(o.id), String(o.status), String(o.deliveryType || 'delivery')).map(b => ({
        ...b,
        text: `#${String(o.id).slice(-4)} ${b.text}`,
      }));
      if (buttons.length) inline_keyboard.push(buttons);
    }
    inline_keyboard.push([...refreshRow, ...portalRowFor(link.role, webappUrl)]);
  }

  await deliverTelegram(env, 'staff', chatId, text, { inline_keyboard });
}

export async function notifyStaffBotNewOrder(env: Env, order: any) {
  const token = env.STAFF_BOT_TOKEN;
  if (!token) return;
  const webappUrl = webappUrlOf(env);

  const { results } = await env.DB.prepare(
    `SELECT l.chat_id, s.role, s.branch_id
       FROM staff_bot_links l JOIN staff_accounts s ON s.id = l.staff_id
      WHERE s.is_active = 1 LIMIT 100`,
  ).all<any>();
  if (!results || results.length === 0) return;

  const card = { ...order, status: 'received' };
  const alertMsg = orderCardText(card);

  for (const row of results) {
    // Restaurant staff only get orders of their own branch
    if (row.role === 'restaurant' && row.branch_id && order.branchId && row.branch_id !== order.branchId) continue;
    if (row.role === 'courier' && order.deliveryType === 'pickup') continue;
    await deliverTelegram(env, 'staff', Number(row.chat_id), alertMsg, {
      inline_keyboard: orderCardKeyboard(row.role, card, webappUrl),
    });
  }
}

/** Tells linked couriers that a delivery order is ready, with a "take" button. All user text is escaped. */
export async function notifyCouriersOrderReady(env: Env, orderId: string) {
  if (!env.STAFF_BOT_TOKEN) return;
  const o = await env.DB.prepare(
    "SELECT id, address, total, payment_method as paymentMethod, delivery_type as deliveryType, courier_id as courierId, status FROM orders WHERE id = ?",
  )
    .bind(orderId)
    .first<any>();
  if (!o || o.deliveryType === 'pickup' || o.status !== 'ready' || o.courierId) return;
  const { results } = await env.DB.prepare(
    `SELECT l.chat_id FROM staff_bot_links l JOIN staff_accounts s ON s.id = l.staff_id
      WHERE s.is_active = 1 AND s.role = 'courier' LIMIT 100`,
  ).all<any>();
  if (!results || results.length === 0) return;
  const text =
    `📦 <b>Buyurtma tayyor #${escapeHtml(o.id)}</b>\n` +
    `📍 Manzil: <b>${escapeHtml(o.address || 'Buvayda tumani')}</b>\n` +
    `💳 To'lov: ${escapeHtml(String(o.paymentMethod || 'cash').toUpperCase())}\n` +
    `💵 Jami: <b>${formatSum(Number(o.total || 0))} so'm</b>`;
  const markup = { inline_keyboard: [[{ text: '🛵 Olish', callback_data: `staff_status|${o.id}|delivering` }]] };
  for (const row of results) await deliverTelegram(env, 'staff', Number(row.chat_id), text, markup);
}

/** Tells the kitchen (and admins) that the customer cancelled an order. */
export async function notifyStaffOrderCancelled(env: Env, order: { id: string; branchId?: string | null }) {
  if (!env.STAFF_BOT_TOKEN) return;
  const { results } = await env.DB.prepare(
    `SELECT l.chat_id, s.role, s.branch_id
       FROM staff_bot_links l JOIN staff_accounts s ON s.id = l.staff_id
      WHERE s.is_active = 1 LIMIT 100`,
  ).all<any>();
  if (!results || results.length === 0) return;
  const text = `❌ <b>Mijoz buyurtmani bekor qildi #${escapeHtml(order.id)}</b>`;
  for (const row of results) {
    if (row.role === 'courier') continue;
    if (row.role === 'restaurant' && row.branch_id && order.branchId && row.branch_id !== order.branchId) continue;
    await deliverTelegram(env, 'staff', Number(row.chat_id), text);
  }
}

export async function notifyCustomer(env: Env, phone: string, text: string, orderId?: string, extraRows: any[][] = []) {
  const token = env.BOT_TOKEN;
  if (!token || !phone) return;
  const dbUser = await env.DB.prepare('SELECT telegram_id FROM users WHERE phone = ?').bind(normalizePhone(phone)).first<any>();
  if (!dbUser?.telegram_id) return;
  await deliverTelegram(env, 'customer', Number(dbUser.telegram_id), text, {
    inline_keyboard: [...extraRows, trackingRow(env, orderId)],
  });
}

// -------------------------------------------------------------------------
// DELIVERY ALERTS
// -------------------------------------------------------------------------

export async function notifyDeliveryCodeEvent(
  env: Env,
  order: { id: string; phone?: string | null; customer_phone?: string | null; delivery_type?: string | null },
  event: 'code_created' | 'code_locked',
) {
  if (event === 'code_created') await notifyOrderStatus(env, order, 'delivering');
  else await notifyAdminsAboutOrder(env, order.id, 'code_locked');
}

export type AdminAlertKind = 'late' | 'not_received' | 'code_locked' | 'courier_cancelled';

const CONFIRMED_LABELS: Record<string, string> = { code: 'mijoz kodi bilan tasdiqlangan', admin: 'admin kodsiz yakunlagan' };

/** Sends one alert about an order to every linked, active admin. All stored text is escaped. */
export async function notifyAdminsAboutOrder(env: Env, orderId: string, kind: AdminAlertKind, minutes?: number, limitMinutes?: number) {
  if (!env.STAFF_BOT_TOKEN) return;
  // Never select delivery_code here
  const o = await env.DB.prepare(
    'SELECT id, courier_name, courier_phone, customer_name, customer_phone, phone, address, cancel_reason, delivery_confirmed_by FROM orders WHERE id = ?',
  )
    .bind(orderId)
    .first<any>();
  if (!o) return;
  const { results } = await env.DB.prepare(
    `SELECT l.chat_id FROM staff_bot_links l JOIN staff_accounts s ON s.id = l.staff_id
      WHERE s.is_active = 1 AND s.role = 'admin' LIMIT 100`,
  ).all<any>();
  if (!results || results.length === 0) return;

  const id = escapeHtml(o.id);
  let head: string;
  if (kind === 'late') {
    head = `⏰ <b>Yetkazish kechikmoqda #${id}</b>\nKuryer olganiga ${minutes} daqiqa bo'ldi (me'yor: ${limitMinutes} daqiqa).`;
  } else if (kind === 'not_received') {
    const reports = await env.DB.prepare('SELECT COUNT(*) AS n FROM orders WHERE phone = ? AND not_received_at > ?')
      .bind(o.phone, Date.now() - 90 * 86_400_000)
      .first<{ n: number }>();
    head =
      `🚨 <b>Mijoz: buyurtmani olmadim! #${id}</b>\nTopshirish: ${CONFIRMED_LABELS[o.delivery_confirmed_by] || "noma'lum"}\n` +
      `Bu mijozning 90 kun ichidagi xabarlari: ${Number(reports?.n) || 0} ta`;
  } else if (kind === 'code_locked') {
    head = `🔒 <b>Yetkazish kodi 5 marta noto'g'ri kiritildi #${id}</b>\nKuryer endi yakunlay olmaydi. Mijozga qo'ng'iroq qiling. Taomni olgan bo'lsa, buyurtmani o'zingiz yakunlang.`;
  } else {
    head = `⚠️ <b>Kuryer olgan buyurtmasini bekor qildi #${id}</b>\nSabab: ${escapeHtml(o.cancel_reason || "ko'rsatilmagan")}\nTaom kuryerda qolgan bo'lishi mumkin.`;
  }
  const text =
    `${head}\n🛵 Kuryer: ${escapeHtml(o.courier_name || 'biriktirilmagan')}, ${escapeHtml(o.courier_phone || '-')}\n` +
    `👤 Mijoz: ${escapeHtml(o.customer_name || 'Mijoz')}, ${escapeHtml(o.customer_phone || o.phone || '-')}\n` +
    `📍 ${escapeHtml(o.address || '-')}`;
  const markup = { inline_keyboard: [[portalButtons(webappUrlOf(env)).admin]] };
  for (const row of results) await deliverTelegram(env, 'staff', Number(row.chat_id), text, markup);
}

/** Cron: one alert per take for orders on the way longer than `limitMinutes`. */
export async function notifyLateDeliveries(env: Env, limitMinutes: number) {
  // Nothing could be sent: claim nothing
  if (!env.STAFF_BOT_TOKEN) return;
  const now = Date.now();
  const { results } = await env.DB.prepare(
    "SELECT id, courier_id, courier_taken_at, address FROM orders WHERE status = 'delivering' AND late_alerted_at IS NULL AND courier_taken_at < ? ORDER BY courier_taken_at LIMIT 10",
  )
    .bind(now - limitMinutes * 60_000)
    .all<any>();
  for (const o of results || []) {
    try {
      const claim = await env.DB.prepare(
        "UPDATE orders SET late_alerted_at = ? WHERE id = ? AND status = 'delivering' AND late_alerted_at IS NULL AND courier_taken_at = ?",
      )
        .bind(now, o.id, o.courier_taken_at)
        .run();
      if (!claim.meta?.changes) continue;
      const minutes = Math.floor((now - Number(o.courier_taken_at)) / 60_000);
      await notifyAdminsAboutOrder(env, o.id, 'late', minutes, limitMinutes);
      if (!o.courier_id) continue;
      const { results: chats } = await env.DB.prepare(
        `SELECT l.chat_id FROM staff_bot_links l JOIN staff_accounts s ON s.id = l.staff_id
          WHERE s.is_active = 1 AND s.role = 'courier' AND s.id = ? LIMIT 10`,
      )
        .bind(o.courier_id)
        .all<any>();
      const text =
        `⏰ <b>Buyurtma #${escapeHtml(o.id)} kechikmoqda</b>\nOlganingizga ${minutes} daqiqa bo'ldi.\n📍 ${escapeHtml(o.address || '-')}\n` +
        `Yetkazgan bo'lsangiz, mijozdan kodni so'rab, "Yetkazildi"ni bosing.`;
      const markup = { inline_keyboard: [[{ text: '✅ Yetkazildi', callback_data: `staff_status|${o.id}|completed` }]] };
      for (const row of chats || []) await deliverTelegram(env, 'staff', Number(row.chat_id), text, markup);
    } catch (e) {
      console.error('Late delivery alert error:', o.id, e);
    }
  }
}

/** The code block of the "courier is on the way" message, read at send time. */
async function deliveryCodeText(env: Env, orderId: string): Promise<string> {
  const row = await env.DB.prepare("SELECT delivery_code AS c FROM orders WHERE id = ? AND status = 'delivering'").bind(orderId).first<{ c: string | null }>();
  if (!row?.c) return '';
  const code = escapeHtml(row.c);
  return (
    `\n\n🔐 Yetkazish kodi: <b>${code}</b>\nKodni aytsangiz, buyurtmani olgan hisoblanasiz. Uni kuryerga faqat taom qo'lingizda bo'lganda ayting.\nAgar bir nechta kod kelgan bo'lsa, eng oxirgisi amal qiladi.` +
    `\n\n🔐 Код доставки: <b>${code}</b>\nНазвав код, вы подтверждаете получение. Называйте его курьеру только когда еда у вас в руках.\nЕсли кодов несколько, действует последний.`
  );
}

/** Tells the customer about a status change. The first "completed" message also asks for a rating. */
export async function notifyOrderStatus(
  env: Env,
  order: { id: string; phone?: string | null; customer_phone?: string | null; delivery_type?: string | null },
  status: string,
  safeReason = '',
) {
  let text = customerStatusText(escapeHtml(order.id), status, safeReason, order.delivery_type || 'delivery');
  const phone = order.customer_phone || order.phone;
  if (!text || !phone) return;
  if (status === 'delivering' && env.BOT_TOKEN) {
    try {
      text += await deliveryCodeText(env, order.id);
    } catch (e) {
      console.error('Delivery code message error:', e);
    }
  }
  const extraRows: any[][] = [];
  if (status === 'completed' && env.BOT_TOKEN) {
    // The survey is an extra: if it can't be claimed, the status message still goes out
    try {
      if (await claimSurvey(env.DB, order.id, normalizePhone(phone))) {
        text += SURVEY_QUESTION;
        extraRows.push(starRow('rf', order.id));
      }
    } catch (e) {
      console.error('Rating survey error:', e);
    }
    try {
      const o = await loadRatingOrder(env.DB, order.id);
      if (o && canReportNotReceived(o)) extraRows.push(notReceivedRow(o.id));
    } catch (e) {
      console.error('Not received button error:', e);
    }
  }
  await notifyCustomer(env, phone, text, order.id, extraRows);
}
