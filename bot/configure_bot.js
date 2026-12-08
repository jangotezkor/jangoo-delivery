import dotenv from 'dotenv';
dotenv.config();

const BOT_TOKEN = process.env.BOT_TOKEN || process.argv[2];
const WEBAPP_URL = process.env.WEBAPP_URL || 'https://jangoo-delivery.cartercrons.workers.dev';

if (!BOT_TOKEN) {
  console.error("❌ Xatolik: BOT_TOKEN ko'rsatilmadi!");
  console.log("Foydalanish: node bot/configure_bot.js <BOT_TOKEN>");
  process.exit(1);
}

const API_BASE = `https://api.telegram.org/bot${BOT_TOKEN}`;

async function apiCall(method, body) {
  const res = await fetch(`${API_BASE}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return res.json();
}

async function configureBot() {
  console.log(`🤖 @Jangoo_Tezkor_bot sozlanmoqda...`);
  console.log(`🌐 WebApp URL: ${WEBAPP_URL}`);

  // 1. Set Chat Menu Button
  const menuRes = await apiCall('setChatMenuButton', {
    menu_button: {
      type: 'web_app',
      text: '🍔 Jangoo Delivery',
      web_app: { url: WEBAPP_URL }
    }
  });
  console.log('1. Menyu tugmasi (Web App):', menuRes.ok ? '✅ O\'rnatildi' : `❌ ${menuRes.description}`);

  // 2. Set Bot Description (Profil ochilganda ko'rinadigan to'liq matn)
  const descText = `🍔 Jangoo Delivery — Restoran va tezkor taomlar yetkazib berish xizmati!\n\n` +
    `🔥 Bizning afzalliklarimiz:\n` +
    `⚡ 30 daqiqada Buvayda tumani bo'ylab tezkor yetkazib beramiz\n` +
    `🌯 Mazali Lavashlar, Chizzi Burgerlar, Shaurma va Shirinliklar\n` +
    `🎁 Har bir xariddan 5% J-Coins keshbek to'plang\n` +
    `🛵 Kuryerlarimiz tezkor va issiq holatda yetkazadi\n\n` +
    `Buyurtma berish uchun pastdagi "🍔 Jangoo Delivery" tugmasini bosing!`;

  const descRes = await apiCall('setMyDescription', { description: descText });
  console.log('2. Bot Description (Batafsil ma\'lumot):', descRes.ok ? '✅ O\'rnatildi' : `❌ ${descRes.description}`);

  // 3. Set Short Description (Ulashilganda va qisqa ko'rinadigan matn)
  const shortDesc = '⚡ Jangoo Delivery — 30 daqiqada tezkor yetkazib berish! Issiq lavashlar, burgerlar va mazali taomlar.';
  const shortRes = await apiCall('setMyShortDescription', { short_description: shortDesc });
  console.log('3. Bot Qisqa Tavsifi:', shortRes.ok ? '✅ O\'rnatildi' : `❌ ${shortRes.description}`);

  // 4. Set Bot Commands
  const cmdRes = await apiCall('setMyCommands', {
    commands: [
      { command: 'start', description: '🍔 Jangoo ilovasini ochish' },
      { command: 'menu', description: 'Taomlar menyusi va buyurtma' },
      { command: 'status', description: 'Buyurtma holatini kuzatish' },
      { command: 'aloqa', description: 'Koll-markaz va filiallar' }
    ]
  });
  console.log('4. Bot buyruqlari (/start, /menu, /status, /aloqa):', cmdRes.ok ? '✅ O\'rnatildi' : `❌ ${cmdRes.description}`);

  console.log('\n🎉 Barcha sozlamalar muvaffaqiyatli yakunlandi!');
}

configureBot().catch(console.error);
