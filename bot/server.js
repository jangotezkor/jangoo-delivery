import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const WEBAPP_URL = process.env.WEBAPP_URL || 'https://jangoo-delivery.cartercrons.workers.dev';

app.use(cors());
app.use(express.json());

// Serve static frontend build if it exists
const distPath = path.join(__dirname, '../dist');
app.use(express.static(distPath));

// API health endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    name: 'Jangoo Delivery API',
    botConnected: Boolean(BOT_TOKEN),
    time: new Date().toISOString()
  });
});

// Direct Webhook / Order API endpoint
app.post('/api/order', async (req, res) => {
  const orderData = req.body;
  console.log('📦 Yangi buyurtma qabul qilindi:', orderData);

  // If user has a telegram ID and bot token is configured, send receipt
  if (BOT_TOKEN && orderData.telegramUserId) {
    try {
      const text = `🎉 *Yangi buyurtma qabul qilindi!*\n\n` +
        `🆔 *Buyurtma ID:* #${orderData.orderId}\n` +
        `💰 *Jami summa:* ${orderData.total?.toLocaleString()} so'm\n` +
        `📍 *Manzil:* ${orderData.address}\n` +
        `⏱ *Yetkazish vaqti:* ${orderData.eta || '25-35 daqiqa'}\n` +
        `💳 *To'lov usuli:* ${orderData.paymentMethod?.toUpperCase()}\n\n` +
        `_Buyurtmangiz tayyorlanmoqda! Tez orada kuryerimiz yo'lga chiqadi._ 🛵`;

      await sendTelegramMessage(orderData.telegramUserId, text);
    } catch (err) {
      console.error('Telegram xabarini yuborishda xatolik:', err);
    }
  }

  res.json({ success: true, message: 'Buyurtma saqlandi' });
});

// Fallback to React app index.html for SPA routing
app.use((req, res) => {
  res.sendFile(path.join(distPath, 'index.html'), (err) => {
    if (err) {
      res.send(`
        <html>
          <body style="font-family: sans-serif; text-align: center; padding: 50px;">
            <h2>🍕 Jangoo Delivery Serveri ishlamoqda!</h2>
            <p>WebApp: <a href="${WEBAPP_URL}">${WEBAPP_URL}</a></p>
          </body>
        </html>
      `);
    }
  });
});

// Helper: Send message via Telegram Bot API
async function sendTelegramMessage(chatId, text, replyMarkup = null) {
  if (!BOT_TOKEN) return;
  const url = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;
  const body = {
    chat_id: chatId,
    text,
    parse_mode: 'Markdown',
    reply_markup: replyMarkup
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return response.json();
}

// Telegram Long Polling for Bot commands
let offset = 0;
async function pollTelegramBot() {
  if (!BOT_TOKEN) {
    console.log('⚠️ BOT_TOKEN topilmadi.');
    return;
  }

  console.log('🤖 Jangoo Telegram Boti faollashtirildi, xabarlar kutilmoqda...');

  while (true) {
    try {
      const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getUpdates?offset=${offset}&timeout=30`);
      const data = await response.json();

      if (data.ok && Array.isArray(data.result)) {
        for (const update of data.result) {
          offset = update.update_id + 1;
          await handleTelegramUpdate(update);
        }
      }
    } catch (e) {
      // Wait 3 seconds on network error before retrying
      await new Promise(r => setTimeout(r, 3000));
    }
  }
}

async function handleTelegramUpdate(update) {
  const message = update.message;
  if (!message) return;

  const chatId = message.chat.id;
  const firstName = message.from.first_name || 'Xaridor';

  // 1. WebApp Data returned by Telegram Mini App
  if (message.web_app_data) {
    try {
      const received = JSON.parse(message.web_app_data.data);
      console.log('📲 WebApp orqali kelgan buyurtma:', received);

      const receipt = `✅ *Buyurtmangiz qabul qilindi!*\n\n` +
        `🆔 *Buyurtma:* #${received.orderId}\n` +
        `💵 *Jami to'lov:* ${received.total?.toLocaleString()} so'm\n` +
        `🛵 *Yetkazish turi:* ${received.deliveryType === 'delivery' ? 'Yetkazib berish' : 'Filialdan olib ketish'}\n` +
        `💳 *To'lov usuli:* ${received.payment?.toUpperCase()}\n\n` +
        `_Buyurtmangiz holatini ilova ichidagi "Buyurtmalar" bo'limida kuzatishingiz mumkin._\n` +
        `Yoqimli ishtaha! 😋`;

      await sendTelegramMessage(chatId, receipt);
      return;
    } catch (err) {
      console.error('WebApp data parsing error:', err);
    }
  }

  // Persistent Keyboard: Covers the message input and paperclip area with full-width action buttons
  const mainReplyKeyboard = {
    keyboard: [
      [
        {
          text: '🍔 Jangoo Delivery (Buyurtma berish)',
          web_app: { url: WEBAPP_URL }
        }
      ],
      [
        {
          text: '👨‍🍳 Restoran',
          web_app: { url: `${WEBAPP_URL}?portal=restaurant` }
        },
        {
          text: '🛵 Kuryer',
          web_app: { url: `${WEBAPP_URL}?portal=courier` }
        },
        {
          text: '👑 Admin',
          web_app: { url: `${WEBAPP_URL}?portal=admin` }
        }
      ]
    ],
    resize_keyboard: true,
    is_persistent: true,
    input_field_placeholder: 'Taom buyurtma qilish uchun "Jangoo Delivery"ni bosing 👆'
  };

  // Intercept and reject any music, audio, voice, files, videos, photos, stickers
  const isMedia = Boolean(
    message.audio ||
    message.voice ||
    message.document ||
    message.video ||
    message.video_note ||
    message.photo ||
    message.sticker
  );

  if (isMedia) {
    try {
      await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/deleteMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, message_id: message.message_id })
      });
    } catch (e) {}

    const rejectText =
      `⛔ *Musiqa va fayllar qabul qilinmaydi!*\n\n` +
      `🍔 *Jangoo Delivery* — bu faqat mazali taomlar yetkazib berish xizmati.\n` +
      `Ushbu botga musiqa, audio, fayl yoki media yuklash imkoni mavjud emas va qabul qilinmaydi.\n\n` +
      `Taom buyurtma qilish uchun pastdagi *"🍔 Jangoo Delivery (Buyurtma berish)"* tugmasini bosing! 👇`;

    await sendTelegramMessage(chatId, rejectText, mainReplyKeyboard);
    return;
  }

  // 2. /start command
  if (message.text?.startsWith('/start')) {
    const welcomeText = `Assalomu alaykum, *${firstName}*! 👋\n\n` +
      `🔥 *Jangoo Fast Food & Delivery* xizmatiga xush kelibsiz!\n\n` +
      `Bizda eng mazali lavashlar, chizzi burgerlar, shaurma, qarsildoq tovuq va nozik shirinliklarni qulay narxda buyurtma qilishingiz mumkin.\n\n` +
      `🚀 *30 daqiqada Buvayda tumani bo'ylab tezkor yetkazib beramiz!*\n` +
      `🎁 Har bir xariddan *5% J-Coins keshbek* hisobingizga tushadi!\n\n` +
      `Pastdagi *"🍔 Jangoo Delivery (Buyurtma berish)"* tugmasini bosing: 👇`;

    await sendTelegramMessage(chatId, welcomeText, mainReplyKeyboard);
    return;
  }

  // 3. /menu or other messages
  if (message.text?.startsWith('/menu')) {
    await sendTelegramMessage(chatId, 'Menyuni ochish va taom tanlash uchun pastdagi tugmani bosing: 👇', mainReplyKeyboard);
    return;
  }

  // Fallback
  await sendTelegramMessage(
    chatId,
    `Assalomu alaykum, *${firstName}*! 👋\n\nBuyurtma berish uchun pastdagi *"🍔 Jangoo Delivery (Buyurtma berish)"* tugmasini bosing! 👇`,
    mainReplyKeyboard
  );
}

// Start Server
app.listen(PORT, () => {
  console.log(`===============================================`);
  console.log(`🚀 Jangoo Delivery Serveri ishga tushdi:`);
  console.log(`🌐 Server Porti: http://localhost:${PORT}`);
  console.log(`📱 WebApp URL: ${WEBAPP_URL}`);
  console.log(`===============================================`);

  // Start polling in background if BOT_TOKEN is present
  pollTelegramBot();
});
