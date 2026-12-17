// =========================================================================
// TELEGRAM BOTS: customer bot + staff bot (@Jangoo_service_bot)
// =========================================================================

import type { Env } from './index';
import { escapeHtml, normalizePhone, randomToken, safeEqual } from './security';
import { STAFF_STATUS_PERMISSIONS, applyOrderTransition, checkStaffTransition } from './orderStatus';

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

async function answerCallback(token: string | undefined, id: string, text?: string) {
  if (!token) return;
  await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ callback_query_id: id, text }),
  }).catch(() => {});
}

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
  received: 'Qabul qilindi ⏱',
  cooking: 'Oshxonada pishirilmoqda 🍳',
  ready: 'Kuryerga topshirildi 🤝',
  delivering: "Kuryer yo'lda 🛵",
  completed: 'Yetkazib berildi ✅',
  cancelled: 'Bekor qilingan ❌',
};

const SUPPORT_URL = 'https://t.me/jangoo_support_bot';

const CONTACT_TEXT =
  `📞 <b>Jangoo aloqa markazi</b>\n\n` +
  `☎️ Koll-markaz: +998 (71) 200-88-00\n` +
  `💬 Telegram: @jangoo_support_bot\n` +
  `⏱ Ish vaqti: 09:00–02:00`;

/** Customer reply keyboard. The share-phone button is shown only until the account is linked. */
function customerKeyboard(webappUrl: string, linked: boolean) {
  const keyboard: any[][] = [
    [{ text: '🍔 Buyurtma berish', web_app: { url: webappUrl } }],
    [
      { text: '📦 Buyurtmalarim', web_app: { url: `${webappUrl}?tab=orders` } },
      { text: '🎁 Aksiyalar', web_app: { url: `${webappUrl}?tab=promos` } },
    ],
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
// CUSTOMER BOT
// -------------------------------------------------------------------------

export async function handleTelegramWebhook(request: Request, env: Env): Promise<Response> {
  if (!(await isTelegramRequestAuthentic(request, env))) {
    return new Response('Forbidden', { status: 403 });
  }
  const token = env.BOT_TOKEN;
  const webappUrl = webappUrlOf(env);

  try {
    const update = (await request.json()) as any;

    // 1. Inline callback queries
    if (update.callback_query) {
      const cb = update.callback_query;
      const chatId = cb.message?.chat?.id;
      const data = String(cb.data || '');
      await answerCallback(token, cb.id);

      if (chatId) {
        if (data === 'cb_branches') {
          const branchMsg =
            `📍 <b>Jangoo filiallari (Buvayda tumani)</b>\n\n` +
            `🏢 <b>Buvayda markaz:</b> Yangiqo'rg'on shaharchasi, Mustaqillik shoh ko'chasi, 1-uy\n` +
            `⏱ Ish vaqti: 09:00–02:00\n` +
            `📞 Tel: +998 (71) 200-88-00\n\n` +
            `🏢 <b>Jaloyir filiali:</b> Jaloyir MFY, Farg'ona yo'li, 15-uy\n` +
            `⏱ Ish vaqti: 09:00–01:00\n` +
            `📞 Tel: +998 (71) 200-88-00\n\n` +
            `<i>Buvayda tumani bo'ylab 30 daqiqada yetkazib beramiz.</i> 🛵`;
          await deliverTelegram(env, 'customer', chatId, branchMsg, {
            inline_keyboard: [[{ text: '🍔 Buyurtma berish', web_app: { url: webappUrl } }]],
          });
        } else if (data === 'cb_contact') {
          await deliverTelegram(env, 'customer', chatId, CONTACT_TEXT, {
            inline_keyboard: [
              [{ text: '💬 Operatorga yozish', url: SUPPORT_URL }],
              [{ text: '🍔 Buyurtma berish', web_app: { url: webappUrl } }],
            ],
          });
        } else if (data === 'cb_status') {
          await sendOrderStatus(token, chatId, env, webappUrl);
        }
      }
      return new Response('OK');
    }

    const message = update.message;
    if (!message?.chat) return new Response('OK');

    const chatId: number = message.chat.id;
    const firstName = escapeHtml(message.from?.first_name || 'Xaridor');

    // Users whose Telegram account is already linked to a phone don't need the "share phone" button.
    const linkedUser = await env.DB.prepare('SELECT 1 AS ok FROM users WHERE telegram_id = ? LIMIT 1').bind(chatId).first<any>();
    const mainReplyKeyboard = customerKeyboard(webappUrl, Boolean(linkedUser));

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
          .bind(`u_${randomToken(9)}`, phone, String(message.from?.first_name || 'Mijoz').slice(0, 50), chatId, 10000, `unused_${randomToken(24)}`, Date.now())
          .run();
      }
      // A Telegram account can only be linked to one phone
      await env.DB.prepare('UPDATE users SET telegram_id = NULL WHERE telegram_id = ? AND phone != ?').bind(chatId, phone).run();
      await deliverTelegram(
        env,
        'customer',
        chatId,
        `✅ Tayyor! Raqamingiz ulandi: <b>${escapeHtml(phone)}</b>\n\nEndi <b>"🍔 Buyurtma berish"</b>ni bosing. Ilovaga kirish kodi shu chatga keladi.`,
        customerKeyboard(webappUrl, true),
      );
      return new Response('OK');
    }

    // 3. Mini App data returned back into chat
    if (message.web_app_data) {
      try {
        const received = JSON.parse(message.web_app_data.data);
        const receipt =
          `✅ <b>Buyurtmangiz qabul qilindi!</b>\n\n` +
          `🆔 <b>Buyurtma:</b> #${escapeHtml(received.orderId)}\n` +
          `💵 <b>Jami to'lov:</b> ${Number(received.total || 0).toLocaleString()} so'm\n` +
          `🛵 <b>Yetkazish:</b> ${received.deliveryType === 'delivery' ? 'Kuryer orqali' : 'Filialdan olib ketish'}\n` +
          `💳 <b>To'lov turi:</b> ${escapeHtml(String(received.payment || '').toUpperCase())}\n\n` +
          `<i>Buyurtmangiz oshxonaga yuborildi va tayyorlanmoqda!</i> 😋`;
        await deliverTelegram(env, 'customer', chatId, receipt, {
          inline_keyboard: [[{ text: '📦 Buyurtmani kuzatish', web_app: { url: `${webappUrl}?tab=orders` } }]],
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
      await deliverTelegram(env, 'customer', chatId, "Bu yerda faqat buyurtma qabul qilinadi. Savol bo'lsa, operatorga yozing 👇", {
        inline_keyboard: [
          [{ text: '💬 Operatorga yozish', url: SUPPORT_URL }],
          [{ text: '🍔 Buyurtma berish', web_app: { url: webappUrl } }],
        ],
      });
      return new Response('OK');
    }

    if (text.startsWith('/start')) {
      const welcomeText = linkedUser
        ? `Assalomu alaykum, <b>${firstName}</b>! 👋\n` +
          `Jangoo – Buvayda bo'ylab 30 daqiqada yetkazib berish.\n` +
          `Buyurtma uchun <b>"🍔 Buyurtma berish"</b>ni bosing 👇`
        : `Assalomu alaykum, <b>${firstName}</b>! 👋\n` +
          `Jangoo – Buvayda bo'ylab 30 daqiqada yetkazib berish.\n` +
          `Boshlash uchun raqamingizni ulashing 👇`;
      await deliverTelegram(env, 'customer', chatId, welcomeText, mainReplyKeyboard);
      return new Response('OK');
    }

    if (text.startsWith('/menu')) {
      await deliverTelegram(env, 'customer', chatId, 'Taom tanlash uchun <b>"🍔 Buyurtma berish"</b>ni bosing 👇', mainReplyKeyboard);
      return new Response('OK');
    }

    if (text.startsWith('/status')) {
      await sendOrderStatus(token, chatId, env, webappUrl);
      return new Response('OK');
    }

    if (text.startsWith('/aloqa') || text.startsWith('/contact')) {
      await deliverTelegram(env, 'customer', chatId, CONTACT_TEXT, {
        inline_keyboard: [[{ text: '💬 Operatorga yozish', url: SUPPORT_URL }]],
      });
      return new Response('OK');
    }

    if (text.startsWith('/yordam') || text.startsWith('/help')) {
      const helpMsg =
        `ℹ️ <b>Buyruqlar</b>\n\n` +
        `/start – Bosh menyu\n` +
        `/menu – Taomlar menyusi\n` +
        `/status – Oxirgi buyurtma holati\n` +
        `/aloqa – Filiallar va aloqa\n` +
        `/yordam – Yordam\n\n` +
        `Buyurtma uchun pastdagi <b>"🍔 Buyurtma berish"</b> tugmasini bosing.`;
      await deliverTelegram(env, 'customer', chatId, helpMsg, mainReplyKeyboard);
      return new Response('OK');
    }

    await deliverTelegram(
      env,
      'customer',
      chatId,
      linkedUser
        ? `Buyurtma uchun pastdagi <b>"🍔 Buyurtma berish"</b>ni bosing 👇`
        : `Boshlash uchun raqamingizni ulashing, so'ng <b>"🍔 Buyurtma berish"</b>ni bosing 👇`,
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
        'SELECT id, status, total, address, eta FROM orders WHERE customer_phone = ? OR phone = ? ORDER BY created_at DESC LIMIT 1',
      )
        .bind(dbUser.phone, dbUser.phone)
        .first();
    }

    if (order) {
      const text =
        `📦 <b>Buyurtma holati:</b> #${escapeHtml(order.id)}\n\n` +
        `🔄 <b>Holat:</b> ${STATUS_LABELS[order.status] || escapeHtml(order.status)}\n` +
        `💵 <b>Summa:</b> ${Number(order.total || 0).toLocaleString()} so'm\n` +
        `📍 <b>Manzil:</b> ${escapeHtml(order.address || 'Buvayda markaz')}\n` +
        `⏱ <b>Taxminiy yetkazish:</b> ${escapeHtml(order.eta || '30 daqiqa')}\n\n` +
        `<i>Jonli xarita va kuryer radarini ilovada ko'rishingiz mumkin:</i>`;
      await deliverTelegram(env, 'customer', chatId, text, {
        inline_keyboard: [[{ text: '🛵 Buyurtmani kuzatish', web_app: { url: `${webappUrl}?tab=orders` } }]],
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

/** One order as an HTML card (all user data escaped). */
function orderCardText(order: any): string {
  const items = parseItems(order)
    .map((i: any) => `• ${Number(i.quantity) || 1}x ${escapeHtml(i.product?.titleUz || i.title || 'Taom')}`)
    .join('\n');
  const status = String(order.status || 'received');
  const title = status === 'received' ? `🚨 <b>YANGI BUYURTMA #${escapeHtml(order.id)}</b>` : `🔔 <b>Buyurtma #${escapeHtml(order.id)}</b>`;
  return (
    `${title}\n` +
    `Holat: <b>${STAFF_STATUS_TEXT[status] || escapeHtml(status)}</b>\n\n` +
    (items ? `${items}\n\n` : '') +
    `👤 Mijoz: <b>${escapeHtml(order.customerName || 'Mijoz')}</b>\n` +
    `📞 Tel: ${escapeHtml(order.customerPhone || order.phone || '-')}\n` +
    `📍 Manzil: <b>${escapeHtml(order.address || 'Buvayda tumani')}</b>\n` +
    `💳 To'lov: ${escapeHtml(String(order.paymentMethod || 'cash').toUpperCase())}\n` +
    `💵 Jami: <b>${Number(order.total || 0).toLocaleString()} so'm</b>` +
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

    const linkPrompt =
      `🔐 <b>Jangoo xodimlar boti</b>\n\n` +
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

      const link = await getStaffLink(env, chatId);
      if (!link) {
        await answerCallback(token, cb.id, "Ruxsat yo'q");
        await deliverTelegram(env, 'staff', chatId, linkPrompt, contactKeyboard('📱 Raqamni ulashish'));
        return new Response('OK');
      }
      await answerCallback(token, cb.id);
      const staffReplyKeyboard = staffKeyboard(link.role, webappUrl);

      if (data.startsWith('staff_status|')) {
        const [, orderId, nextStatus] = data.split('|');
        const allowed = STAFF_STATUS_PERMISSIONS[link.role] || [];
        if (!orderId || !allowed.includes(nextStatus)) {
          await deliverTelegram(env, 'staff', chatId, "⛔ Bu holatni o'zgartirishga ruxsatingiz yo'q.", staffReplyKeyboard);
          return new Response('OK');
        }
        const order = await env.DB.prepare('SELECT id, status, branch_id, delivery_type FROM orders WHERE id = ?').bind(orderId).first<any>();
        if (!order) {
          await deliverTelegram(env, 'staff', chatId, 'Buyurtma topilmadi.', staffReplyKeyboard);
          return new Response('OK');
        }
        const denied = checkStaffTransition({ role: link.role, branchId: link.branch_id }, order, nextStatus);
        if (denied) {
          await deliverTelegram(env, 'staff', chatId, `⛔ ${escapeHtml(denied)}`, staffReplyKeyboard);
          return new Response('OK');
        }
        const extraSets = nextStatus === 'cancelled' ? ['cancelled_by = ?'] : [];
        const extraBindings = nextStatus === 'cancelled' ? [link.role] : [];
        const changed = await applyOrderTransition(env.DB, orderId, order.status, nextStatus, extraSets, extraBindings);
        if (!changed) {
          await deliverTelegram(env, 'staff', chatId, "Buyurtma holati hozirgina o'zgardi. /buyurtmalar orqali yangilang.", staffReplyKeyboard);
          return new Response('OK');
        }
        await deliverTelegram(
          env,
          'staff',
          chatId,
          `🔄 Buyurtma <b>#${escapeHtml(orderId)}</b>: <b>${STAFF_STATUS_TEXT[nextStatus] || escapeHtml(nextStatus)}</b>`,
          staffReplyKeyboard,
        );
        return new Response('OK');
      }

      if (data === 'staff_refresh_orders') {
        await sendActiveOrdersToStaff(token, chatId, env, webappUrl, link);
      }
      return new Response('OK');
    }

    const message = update.message;
    if (!message?.chat) return new Response('OK');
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
        `📊 <b>Jangoo Buvayda – statistika</b>\n\n` +
        `📦 Jami buyurtmalar: <b>${stats?.totalCount || 0} ta</b>\n` +
        `🔥 Hozir faol: <b>${stats?.activeCount || 0} ta</b>\n` +
        `💵 Umumiy tushum: <b>${Number(stats?.revenue || 0).toLocaleString()} so'm</b>`;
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

/**
 * Status buttons a role may press for an order, only for steps after the current status.
 * Final authorization is still done by STAFF_STATUS_PERMISSIONS when the button is pressed.
 */
function statusButtonsFor(role: string, orderId: string, currentStatus = 'received') {
  const id = orderId;
  const all: Record<string, { text: string; callback_data: string }> = {
    cooking: { text: '🍳 Tayyorlash', callback_data: `staff_status|${id}|cooking` },
    ready: { text: '📦 Tayyor', callback_data: `staff_status|${id}|ready` },
    delivering: { text: "🛵 Yo'lda", callback_data: `staff_status|${id}|delivering` },
    completed: { text: '✅ Yetkazildi', callback_data: `staff_status|${id}|completed` },
  };
  const currentIndex = ORDER_FLOW.indexOf(currentStatus);
  if (currentIndex === -1) return [];
  return (STAFF_STATUS_PERMISSIONS[role] || [])
    // Kitchen can only finish pickup orders (checked by the API); the bot shows the delivery flow.
    .filter(s => all[s] && ORDER_FLOW.indexOf(s) > currentIndex && !(role === 'restaurant' && s === 'completed'))
    .map(s => all[s]);
}

function orderCardKeyboard(role: string, order: any, webappUrl: string) {
  const buttons = statusButtonsFor(role, String(order.id), String(order.status || 'received'));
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
  const stmt = branchFilter
    ? env.DB.prepare(
        "SELECT id, status, total, address, customer_name as customerName, customer_phone as customerPhone FROM orders WHERE status NOT IN ('completed', 'cancelled') AND (branch_id = ? OR branch_id IS NULL) ORDER BY created_at DESC LIMIT 8",
      ).bind(link.branch_id)
    : env.DB.prepare(
        "SELECT id, status, total, address, customer_name as customerName, customer_phone as customerPhone FROM orders WHERE status NOT IN ('completed', 'cancelled') ORDER BY created_at DESC LIMIT 8",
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
            `📍 ${escapeHtml(o.address || 'Buvayda tumani')}\n` +
            `💵 ${Number(o.total || 0).toLocaleString()} so'm`,
        )
        .join('\n\n');
    for (const o of orders) {
      const buttons = statusButtonsFor(link.role, String(o.id), String(o.status)).map(b => ({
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
    await deliverTelegram(env, 'staff', Number(row.chat_id), alertMsg, {
      inline_keyboard: orderCardKeyboard(row.role, card, webappUrl),
    });
  }
}

export async function notifyCustomer(env: Env, phone: string, text: string) {
  const token = env.BOT_TOKEN;
  if (!token || !phone) return;
  const dbUser = await env.DB.prepare('SELECT telegram_id FROM users WHERE phone = ?').bind(normalizePhone(phone)).first<any>();
  if (!dbUser?.telegram_id) return;
  await deliverTelegram(env, 'customer', Number(dbUser.telegram_id), text, {
    inline_keyboard: [[{ text: '📦 Buyurtmani kuzatish', web_app: { url: `${webappUrlOf(env)}?tab=orders` } }]],
  });
}
