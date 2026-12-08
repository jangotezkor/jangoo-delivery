// =========================================================================
// TELEGRAM BOTS: customer bot + staff bot (@Jangoo_service_bot)
// =========================================================================

import type { Env } from './index';
import { escapeHtml, normalizePhone, randomToken, safeEqual } from './security';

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

export async function sendTelegram(token: string | undefined, chatId: number, text: string, replyMarkup: unknown = null) {
  if (!token) return;
  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', reply_markup: replyMarkup }),
    });
    if (!res.ok) {
      // Fallback without parse_mode if HTML formatting fails
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: text.replace(/<[^>]*>/g, ''), reply_markup: replyMarkup }),
      });
    }
  } catch (e) {
    console.error('sendTelegram error:', e);
  }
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
  received: 'Qabul qilindi вЏ±',
  cooking: 'Oshxonada pishirilmoqda рџЌі',
  ready: 'Kuryerga topshirildi рџ¤ќ',
  delivering: "Kuryer yo'lda рџ›µ",
  completed: 'Yetkazib berildi вњ…',
  cancelled: 'Bekor qilingan вќЊ',
};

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
            `рџ“Ќ <b>Jangoo Filiallari (Buvayda tumani):</b>\n\n` +
            `рџЏў <b>Buvayda markaz:</b> Yangiqo'rg'on shaharchasi, Mustaqillik shoh ko'chasi, 1-uy\n` +
            `вЏ± Ish vaqti: 09:00 - 02:00\n` +
            `рџ“ћ Tel: +998 (71) 200-88-00\n\n` +
            `рџЏў <b>Jaloyir filiali:</b> Jaloyir MFY, Farg'ona yo'li, 15-uy\n` +
            `вЏ± Ish vaqti: 09:00 - 01:00\n` +
            `рџ“ћ Tel: +998 (71) 200-88-00\n\n` +
            `<i>Buvayda tumani bo'ylab 30 daqiqada tezkor yetkazib beramiz!</i> рџ›µ`;
          await sendTelegram(token, chatId, branchMsg, {
            inline_keyboard: [[{ text: 'рџЌ” Taom tanlash va buyurtma', web_app: { url: webappUrl } }]],
          });
        } else if (data === 'cb_contact') {
          const contactMsg =
            `рџ“ћ <b>Jangoo Tezkor Aloqa Markazi:</b>\n\n` +
            `вЋпёЏ Yagona koll-markaz: +998 (71) 200-88-00\n` +
            `рџ’¬ Telegram qo'llab-quvvatlash: @jangoo_support_bot\n` +
            `вЏ± Xizmat ko'rsatish: 24/7 uzluksiz\n\n` +
            `<i>Taklif yoki savollaringiz bo'lsa, xizmatimiz doimo aloqada!</i>`;
          await sendTelegram(token, chatId, contactMsg, {
            inline_keyboard: [
              [{ text: 'рџ’¬ Operatorga yozish', url: 'https://t.me/jangoo_support_bot' }],
              [{ text: 'рџЌ” Menyuni ochish', web_app: { url: webappUrl } }],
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

    const mainReplyKeyboard = {
      keyboard: [
        [{ text: 'рџЌ” Jangoo Delivery (Buyurtma berish)', web_app: { url: webappUrl } }],
        [
          { text: 'рџ“¦ Buyurtmalarim', web_app: { url: `${webappUrl}?tab=orders` } },
          { text: 'рџЋЃ Aksiyalar', web_app: { url: `${webappUrl}?tab=promos` } },
        ],
        [{ text: 'рџ“± Telefon raqamni ulashish', request_contact: true }],
      ],
      resize_keyboard: true,
      is_persistent: true,
      input_field_placeholder: 'Taom buyurtma qilish uchun "Jangoo Delivery"ni bosing рџ‘†',
    };

    // 2. Phone number shared via request_contact: links Telegram account <-> phone.
    //    Only the user's OWN contact is accepted (Telegram guarantees contact.user_id).
    if (message.contact) {
      const phone = ownContactPhone(message);
      if (!phone) {
        await sendTelegram(token, chatId, "вљ пёЏ Iltimos, faqat o'zingizning raqamingizni tugma orqali ulashing.", mainReplyKeyboard);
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
      await sendTelegram(
        token,
        chatId,
        `вњ… Raqamingiz ulandi: <b>${escapeHtml(phone)}</b>\n\nEndi ilovada kirish kodi shu chatga yuboriladi.`,
        mainReplyKeyboard,
      );
      return new Response('OK');
    }

    // 3. Mini App data returned back into chat
    if (message.web_app_data) {
      try {
        const received = JSON.parse(message.web_app_data.data);
        const receipt =
          `вњ… <b>Buyurtmangiz qabul qilindi!</b>\n\n` +
          `рџ†” <b>Buyurtma:</b> #${escapeHtml(received.orderId)}\n` +
          `рџ’µ <b>Jami to'lov:</b> ${Number(received.total || 0).toLocaleString()} so'm\n` +
          `рџ›µ <b>Yetkazish:</b> ${received.deliveryType === 'delivery' ? 'Kuryer orqali' : 'Filialdan olib ketish'}\n` +
          `рџ’і <b>To'lov turi:</b> ${escapeHtml(String(received.payment || '').toUpperCase())}\n\n` +
          `<i>Buyurtmangiz oshxonaga yuborildi va tayyorlanmoqda!</i> рџ‹`;
        await sendTelegram(token, chatId, receipt, {
          inline_keyboard: [[{ text: 'рџ“¦ Buyurtmani jonli kuzatish', web_app: { url: `${webappUrl}?tab=orders` } }]],
        });
        return new Response('OK');
      } catch {}
    }

    const text = String(message.text || '').trim();

    // 4. Reject media (music, files, photos, stickers...)
    const isMedia = Boolean(
      message.audio || message.voice || message.document || message.video || message.video_note || message.photo || message.sticker,
    );
    if (isMedia) {
      if (token) {
        await fetch(`https://api.telegram.org/bot${token}/deleteMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, message_id: message.message_id }),
        }).catch(() => {});
      }
      const rejectText =
        `в›” <b>Musiqa va fayllar qabul qilinmaydi!</b>\n\n` +
        `рџЌ” <b>Jangoo Delivery</b> вЂ” bu faqat mazali taomlar yetkazib berish xizmati.\n` +
        `Ushbu botga musiqa, audio, fayl yoki media yuklash imkoni mavjud emas va qabul qilinmaydi.\n\n` +
        `Taom buyurtma qilish uchun pastdagi <b>"рџЌ” Jangoo Delivery (Buyurtma berish)"</b> tugmasini bosing! рџ‘‡`;
      await sendTelegram(token, chatId, rejectText, mainReplyKeyboard);
      return new Response('OK');
    }

    if (text.startsWith('/start')) {
      const welcomeText =
        `Assalomu alaykum, <b>${firstName}</b>! рџ‘‹\n\n` +
        `рџ”Ґ <b>Jangoo Fast Food & Delivery</b> xizmatiga xush kelibsiz!\n\n` +
        `Bizda eng mazali lavashlar, chizzi burgerlar, qarsildoq tovuq va nozik shirinliklarni qulay narxda buyurtma qilishingiz mumkin.\n\n` +
        `рџљЂ <b>30 daqiqada Buvayda tumani bo'ylab tezkor yetkazib beramiz!</b>\n` +
        `рџЋЃ Har bir xariddan <b>5% J-Coins keshbek</b> hisobingizga tushadi!\n\n` +
        `рџ“± Ilovada ro'yxatdan o'tish uchun avval <b>"Telefon raqamni ulashish"</b> tugmasini bosing.\n` +
        `Keyin <b>"рџЌ” Jangoo Delivery (Buyurtma berish)"</b> tugmasini bosing: рџ‘‡`;
      await sendTelegram(token, chatId, welcomeText, mainReplyKeyboard);
      return new Response('OK');
    }

    if (text.startsWith('/menu')) {
      await sendTelegram(token, chatId, 'Menyuni ochish va taom tanlash uchun pastdagi tugmani bosing: рџ‘‡', mainReplyKeyboard);
      return new Response('OK');
    }

    if (text.startsWith('/status')) {
      await sendOrderStatus(token, chatId, env, webappUrl);
      return new Response('OK');
    }

    if (text.startsWith('/aloqa') || text.startsWith('/contact')) {
      const contactMsg =
        `рџ“ћ <b>Jangoo Tezkor Aloqa Markazi:</b>\n\n` +
        `вЋпёЏ Yagona koll-markaz: +998 (71) 200-88-00\n` +
        `рџ’¬ Telegram qo'llab-quvvatlash: @jangoo_support_bot\n` +
        `вЏ± Ish vaqti: 24/7 uzluksiz`;
      await sendTelegram(token, chatId, contactMsg, mainReplyKeyboard);
      return new Response('OK');
    }

    if (text.startsWith('/yordam') || text.startsWith('/help')) {
      const helpMsg =
        `в„№пёЏ <b>Jangoo Bot Buyruqlari:</b>\n\n` +
        `/start вЂ” Bosh menyu va ilovani ochish\n` +
        `/menu вЂ” Taomlar menyusi\n` +
        `/status вЂ” Oxirgi buyurtmangiz holati\n` +
        `/aloqa вЂ” Filiallar va koll-markaz\n` +
        `/yordam вЂ” Qo'llanma va yordam\n\n` +
        `Pastdagi <b>"рџЌ” Jangoo Delivery (Buyurtma berish)"</b> tugmasi orqali ilovani to'liq ochishingiz mumkin!`;
      await sendTelegram(token, chatId, helpMsg, mainReplyKeyboard);
      return new Response('OK');
    }

    await sendTelegram(
      token,
      chatId,
      `Assalomu alaykum, <b>${firstName}</b>! рџ‘‹\n\nBuyurtma berish uchun pastdagi <b>"рџЌ” Jangoo Delivery (Buyurtma berish)"</b> tugmasini bosing! рџ‘‡`,
      mainReplyKeyboard,
    );
    return new Response('OK');
  } catch (err) {
    console.error('Customer bot webhook error:', err);
    return new Response('OK', { status: 200 });
  }
}

async function sendOrderStatus(token: string | undefined, chatId: number, env: Env, webappUrl: string) {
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
        `рџ“¦ <b>Buyurtma holati:</b> #${escapeHtml(order.id)}\n\n` +
        `рџ”„ <b>Holat:</b> ${STATUS_LABELS[order.status] || escapeHtml(order.status)}\n` +
        `рџ’µ <b>Summa:</b> ${Number(order.total || 0).toLocaleString()} so'm\n` +
        `рџ“Ќ <b>Manzil:</b> ${escapeHtml(order.address || 'Buvayda markaz')}\n` +
        `вЏ± <b>Taxminiy yetkazish:</b> ${escapeHtml(order.eta || '25-35 daqiqa')}\n\n` +
        `<i>Jonli xarita va kuryer radarini ilovada ko'rishingiz mumkin:</i>`;
      await sendTelegram(token, chatId, text, {
        inline_keyboard: [[{ text: 'рџ›µ Jonli kuzatuvni ochish', web_app: { url: `${webappUrl}?tab=orders` } }]],
      });
    } else {
      const hint = dbUser?.phone
        ? 'Hozircha sizda faol buyurtmalar mavjud emas. Yangi buyurtma berish uchun menyuni oching:'
        : "Buyurtmalaringizni ko'rish uchun avval /start orqali telefon raqamingizni ulashing.";
      await sendTelegram(token, chatId, hint, {
        inline_keyboard: [[{ text: 'рџЌ” Menyuni ochish', web_app: { url: webappUrl } }]],
      });
    }
  } catch {
    await sendTelegram(token, chatId, 'Buyurtma holatini olishda xatolik yuz berdi. Iltimos, ilovani ochib tekshiring.');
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

/** Which order statuses each staff role may set. */
export const STAFF_STATUS_PERMISSIONS: Record<string, string[]> = {
  admin: ['received', 'cooking', 'ready', 'delivering', 'completed', 'cancelled'],
  restaurant: ['cooking', 'ready', 'cancelled'],
  courier: ['delivering', 'completed', 'cancelled'],
};

export async function handleStaffTelegramWebhook(request: Request, env: Env): Promise<Response> {
  if (!(await isTelegramRequestAuthentic(request, env))) {
    return new Response('Forbidden', { status: 403 });
  }
  const token = env.STAFF_BOT_TOKEN;
  const webappUrl = webappUrlOf(env);

  try {
    const update = (await request.json()) as any;

    const staffReplyKeyboard = {
      keyboard: [
        [
          { text: 'рџ‘ЁвЂЌрџЌі Restoran (Oshxona)', web_app: { url: `${webappUrl}?portal=restaurant` } },
          { text: 'рџ›µ Kuryer (Yetkazish)', web_app: { url: `${webappUrl}?portal=courier` } },
        ],
        [{ text: 'рџ‘‘ Super Admin', web_app: { url: `${webappUrl}?portal=admin` } }],
        [{ text: 'рџ“¦ Faol Buyurtmalar' }, { text: 'рџ“Љ Bugungi Statistika' }],
      ],
      resize_keyboard: true,
      is_persistent: true,
      input_field_placeholder: 'Portalni tanlang: Oshxona, Kuryer yoki Admin рџ‘‡',
    };
    const linkPrompt =
      `рџ”ђ <b>Jangoo xodimlar boti</b>\n\n` +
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
        await sendTelegram(token, chatId, linkPrompt, contactKeyboard('рџ“± Raqamni ulashish'));
        return new Response('OK');
      }
      await answerCallback(token, cb.id);

      if (data.startsWith('staff_status|')) {
        const [, orderId, nextStatus] = data.split('|');
        const allowed = STAFF_STATUS_PERMISSIONS[link.role] || [];
        if (!orderId || !allowed.includes(nextStatus)) {
          await sendTelegram(token, chatId, "в›” Bu holatni o'zgartirishga ruxsatingiz yo'q.", staffReplyKeyboard);
          return new Response('OK');
        }
        const order = await env.DB.prepare('SELECT branch_id FROM orders WHERE id = ?').bind(orderId).first<any>();
        if (!order) {
          await sendTelegram(token, chatId, 'Buyurtma topilmadi.', staffReplyKeyboard);
          return new Response('OK');
        }
        if (link.role === 'restaurant' && link.branch_id && order.branch_id && order.branch_id !== link.branch_id) {
          await sendTelegram(token, chatId, "в›” Bu buyurtma boshqa filialga tegishli.", staffReplyKeyboard);
          return new Response('OK');
        }
        await env.DB.prepare('UPDATE orders SET status = ? WHERE id = ?').bind(nextStatus, orderId).run();
        const statusNames: Record<string, string> = {
          cooking: 'рџЌі Oshxonada tayyorlanmoqda',
          ready: 'рџ“¦ Tayyor вЂ” Kuryerga topshirildi',
          delivering: "рџ›µ Kuryer yo'lda",
          completed: 'вњ… Yetkazib berildi',
          cancelled: 'вќЊ Bekor qilindi',
        };
        await sendTelegram(
          token,
          chatId,
          `рџ”„ Buyurtma <b>#${escapeHtml(orderId)}</b> holati yangilandi:\n<b>${statusNames[nextStatus] || escapeHtml(nextStatus)}</b>`,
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

    // 2. Linking: staff shares their own phone number, matched against staff_accounts.phone
    if (message.contact) {
      const phone = ownContactPhone(message);
      if (!phone) {
        await sendTelegram(token, chatId, "вљ пёЏ Faqat o'zingizning raqamingizni tugma orqali ulashing.", contactKeyboard('рџ“± Raqamni ulashish'));
        return new Response('OK');
      }
      const { results } = await env.DB.prepare(
        'SELECT id, role, branch_id, phone, name FROM staff_accounts WHERE is_active = 1',
      ).all<any>();
      const staff = (results || []).find(s => normalizePhone(s.phone) === phone);
      if (!staff) {
        await sendTelegram(
          token,
          chatId,
          "в›” Bu raqam faol xodimlar ro'yxatida topilmadi. Admin sizning profilingizga shu raqamni kiritishi kerak.",
        );
        return new Response('OK');
      }
      await env.DB.prepare(
        'INSERT OR REPLACE INTO staff_bot_links (chat_id, staff_id, role, branch_id, linked_at) VALUES (?, ?, ?, ?, ?)',
      )
        .bind(chatId, staff.id, staff.role, staff.branch_id ?? null, Date.now())
        .run();
      await sendTelegram(
        token,
        chatId,
        `вњ… <b>${escapeHtml(staff.name)}</b>, hisobingiz ulandi!\nEndi yangi buyurtmalar haqida bildirishnomalar shu yerga keladi.`,
        staffReplyKeyboard,
      );
      return new Response('OK');
    }

    const link = await getStaffLink(env, chatId);
    if (!link) {
      await sendTelegram(token, chatId, linkPrompt, contactKeyboard('рџ“± Raqamni ulashish'));
      return new Response('OK');
    }

    if (text.startsWith('/start')) {
      const welcome =
        `рџ”ђ <b>Jangoo Boshqaruv va Xodimlar Botiga xush kelibsiz, ${firstName}!</b>\n\n` +
        `Ushbu bot faqat <b>Buvayda tumani</b> jamoasi uchun:\n` +
        `вЂў рџ‘ЁвЂЌрџЌі <b>Restoran (Oshxona KDS)</b> вЂ” taomlarni tayyorlash\n` +
        `вЂў рџ›µ <b>Kuryer</b> вЂ” buyurtmalarni yetkazish\n` +
        `вЂў рџ‘‘ <b>Super Admin</b> вЂ” tizim va ma'lumotlarni to'liq boshqarish\n\n` +
        `Portal tugmalari pastda: рџ‘‡`;
      await sendTelegram(token, chatId, welcome, staffReplyKeyboard);
      return new Response('OK');
    }

    if (text.startsWith('/oshxona')) {
      await sendTelegram(token, chatId, 'рџ‘ЁвЂЌрџЌі <b>Restoran Oshxona (KDS)</b> panelini ochish:', {
        inline_keyboard: [[{ text: 'рџ‘ЁвЂЌрџЌі Oshxona KDS ni ochish', web_app: { url: `${webappUrl}?portal=restaurant` } }]],
      });
      return new Response('OK');
    }

    if (text.startsWith('/kuryer')) {
      await sendTelegram(token, chatId, 'рџ›µ <b>Kuryer Yetkazish</b> radarini ochish:', {
        inline_keyboard: [[{ text: 'рџ›µ Kuryer panelini ochish', web_app: { url: `${webappUrl}?portal=courier` } }]],
      });
      return new Response('OK');
    }

    if (text.startsWith('/admin')) {
      await sendTelegram(token, chatId, 'рџ‘‘ <b>Super Admin Panel</b>:', {
        inline_keyboard: [[{ text: 'рџ‘‘ Admin Panelni ochish', web_app: { url: `${webappUrl}?portal=admin` } }]],
      });
      return new Response('OK');
    }

    if (text.startsWith('/buyurtmalar') || text.includes('Faol Buyurtmalar')) {
      await sendActiveOrdersToStaff(token, chatId, env, webappUrl, link);
      return new Response('OK');
    }

    if (text.startsWith('/statistika') || text.includes('Bugungi Statistika')) {
      if (link.role !== 'admin') {
        await sendTelegram(token, chatId, 'в›” Statistika faqat admin uchun.', staffReplyKeyboard);
        return new Response('OK');
      }
      const stats = await env.DB.prepare(
        "SELECT COUNT(*) as totalCount, SUM(CASE WHEN status != 'cancelled' THEN total ELSE 0 END) as revenue, SUM(CASE WHEN status IN ('received','cooking','ready','delivering') THEN 1 ELSE 0 END) as activeCount FROM orders",
      ).first<any>();
      const msg =
        `рџ“Љ <b>Jangoo Buvayda вЂ” Tizim Statistikasi:</b>\n\n` +
        `рџ“¦ Jami buyurtmalar: <b>${stats?.totalCount || 0} ta</b>\n` +
        `рџ”Ґ Hozir faol jarayonda: <b>${stats?.activeCount || 0} ta</b>\n` +
        `рџ’µ Umumiy tushum: <b>${Number(stats?.revenue || 0).toLocaleString()} so'm</b>\n` +
        `рџ“Ќ Xizmat hududi: <b>Buvayda tumani</b>`;
      await sendTelegram(token, chatId, msg, staffReplyKeyboard);
      return new Response('OK');
    }

    await sendTelegram(
      token,
      chatId,
      `Kerakli boshqaruv bo'limini pastdagi menyudan tanlang рџ‘‡\nYoki /buyurtmalar va /statistika buyruqlaridan foydalaning.`,
      staffReplyKeyboard,
    );
    return new Response('OK');
  } catch (err) {
    console.error('Staff bot webhook error:', err);
    return new Response('OK', { status: 200 });
  }
}

function statusButtonsFor(role: string, orderId: string) {
  const id = orderId;
  const all: Record<string, { text: string; callback_data: string }> = {
    cooking: { text: 'рџЌі Tayyorlash', callback_data: `staff_status|${id}|cooking` },
    ready: { text: 'рџ“¦ Tayyor', callback_data: `staff_status|${id}|ready` },
    delivering: { text: "рџ›µ Yo'lda", callback_data: `staff_status|${id}|delivering` },
    completed: { text: 'вњ… Yetkazildi', callback_data: `staff_status|${id}|completed` },
  };
  const allowed = (STAFF_STATUS_PERMISSIONS[role] || []).filter(s => all[s]);
  const buttons = allowed.map(s => all[s]);
  const rows: { text: string; callback_data: string }[][] = [];
  for (let i = 0; i < buttons.length; i += 2) rows.push(buttons.slice(i, i + 2));
  return rows;
}

async function sendActiveOrdersToStaff(token: string | undefined, chatId: number, env: Env, webappUrl: string, link: StaffLink) {
  const branchFilter = link.role === 'restaurant' && link.branch_id;
  const stmt = branchFilter
    ? env.DB.prepare(
        "SELECT id, status, total, address, customer_name as customerName, customer_phone as customerPhone FROM orders WHERE status NOT IN ('completed', 'cancelled') AND (branch_id = ? OR branch_id IS NULL) ORDER BY created_at DESC LIMIT 5",
      ).bind(link.branch_id)
    : env.DB.prepare(
        "SELECT id, status, total, address, customer_name as customerName, customer_phone as customerPhone FROM orders WHERE status NOT IN ('completed', 'cancelled') ORDER BY created_at DESC LIMIT 5",
      );
  const { results } = await stmt.all<any>();

  if (!results || results.length === 0) {
    await sendTelegram(token, chatId, "вњ… Hozircha navbatda faol buyurtmalar yo'q!", {
      inline_keyboard: [[{ text: 'рџ”„ Yangilash', callback_data: 'staff_refresh_orders' }]],
    });
    return;
  }

  const statusText: Record<string, string> = {
    received: 'рџ†• Yangi (Qabul qilindi)',
    cooking: 'рџЌі Pishirilmoqda',
    ready: 'рџ“¦ Tayyor (Kuryer kutilmoqda)',
    delivering: "рџ›µ Kuryer yo'lda",
  };
  for (const o of results) {
    const msg =
      `рџ”” <b>Buyurtma #${escapeHtml(o.id)}</b>\n` +
      `рџ”„ Holat: <b>${statusText[o.status] || escapeHtml(o.status)}</b>\n` +
      `рџ‘¤ Mijoz: ${escapeHtml(o.customerName || 'Mijoz')} (${escapeHtml(o.customerPhone || '-')})\n` +
      `рџ“Ќ Manzil: ${escapeHtml(o.address || 'Buvayda tumani')}\n` +
      `рџ’µ Summa: <b>${Number(o.total || 0).toLocaleString()} so'm</b>`;
    await sendTelegram(token, chatId, msg, {
      inline_keyboard: [
        ...statusButtonsFor(link.role, String(o.id)),
        [{ text: "рџ‘ЁвЂЌрџЌі Oshxonada ko'rish", web_app: { url: `${webappUrl}?portal=restaurant` } }],
      ],
    });
  }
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

  const itemsSummary = Array.isArray(order.items)
    ? order.items
        .map((i: any) => `вЂў ${Number(i.quantity) || 1}x ${escapeHtml(i.product?.titleUz || i.title || 'Taom')}`)
        .join('\n')
    : '';

  const alertMsg =
    `рџљЁ <b>YANGI BUYURTMA! #${escapeHtml(order.id)}</b>\n\n` +
    (itemsSummary ? `${itemsSummary}\n\n` : '') +
    `рџ‘¤ Mijoz: <b>${escapeHtml(order.customerName || 'Mijoz')}</b>\n` +
    `рџ“ћ Tel: ${escapeHtml(order.customerPhone || order.phone || '-')}\n` +
    `рџ“Ќ Manzil: <b>${escapeHtml(order.address || 'Buvayda tumani')}</b>\n` +
    `рџ’і To'lov: ${escapeHtml(String(order.paymentMethod || 'cash').toUpperCase())}\n` +
    `рџ’µ Jami: <b>${Number(order.total || 0).toLocaleString()} so'm</b>` +
    (order.note ? `\nрџ“ќ Izoh: <i>${escapeHtml(order.note)}</i>` : '');

  for (const row of results) {
    // Restaurant staff only get orders of their own branch
    if (row.role === 'restaurant' && row.branch_id && order.branchId && row.branch_id !== order.branchId) continue;
    await sendTelegram(token, Number(row.chat_id), alertMsg, {
      inline_keyboard: [
        ...statusButtonsFor(row.role, String(order.id)),
        [
          { text: 'рџ‘ЁвЂЌрџЌі Restoran', web_app: { url: `${webappUrl}?portal=restaurant` } },
          { text: 'рџ›µ Kuryer', web_app: { url: `${webappUrl}?portal=courier` } },
        ],
      ],
    });
  }
}

export async function notifyCustomer(env: Env, phone: string, text: string) {
  const token = env.BOT_TOKEN;
  if (!token || !phone) return;
  const dbUser = await env.DB.prepare('SELECT telegram_id FROM users WHERE phone = ?').bind(normalizePhone(phone)).first<any>();
  if (!dbUser?.telegram_id) return;
  await sendTelegram(token, Number(dbUser.telegram_id), text, {
    inline_keyboard: [[{ text: 'рџ“¦ Buyurtmani jonli kuzatish', web_app: { url: `${webappUrlOf(env)}?tab=orders` } }]],
  });
}
