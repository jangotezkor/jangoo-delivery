import dotenv from 'dotenv';
dotenv.config();

const BOT_TOKEN = process.env.BOT_TOKEN || process.argv[2];
const WEBAPP_URL = process.env.WEBAPP_URL || 'https://jangoo-delivery.jangotezkor.workers.dev';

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

// Cashback is mentioned only while the server says it is on (any error counts as off)
async function loyaltyEnabled() {
  try {
    const res = await fetch(`${WEBAPP_URL}/api/settings`);
    return (await res.json()).loyaltyEnabled === true;
  } catch {
    return false;
  }
}

async function configureBot() {
  console.log(`🤖 @Jangoo_Tezkor_bot sozlanmoqda...`);
  console.log(`🌐 WebApp URL: ${WEBAPP_URL}`);

  // 1. Set Chat Menu Button
  const menuRes = await apiCall('setChatMenuButton', {
    menu_button: {
      type: 'web_app',
      text: '🍔 Buyurtma',
      web_app: { url: WEBAPP_URL }
    }
  });
  console.log('1. Menyu tugmasi (Web App):', menuRes.ok ? '✅ O\'rnatildi' : `❌ ${menuRes.description}`);

  // 2. Set Bot Description (Profil ochilganda ko'rinadigan to'liq matn)
  const cashback = await loyaltyEnabled();
  const descText = `🍔 JanGO Delivery — Restoran va tezkor taomlar yetkazib berish xizmati!\n\n` +
    `🔥 Bizning afzalliklarimiz:\n` +
    `⚡ 30 daqiqada Buvayda tumani bo'ylab tezkor yetkazib beramiz\n` +
    `🌯 Mazali Lavashlar, Chizzi Burgerlar, Shaurma va Shirinliklar\n` +
    (cashback ? `🎁 Har bir xariddan 5% J-Coins keshbek to'plang\n` : '') +
    `🛵 Kuryerlarimiz tezkor va issiq holatda yetkazadi\n\n` +
    `Buyurtma berish uchun pastdagi "🍔 Buyurtma berish" tugmasini bosing.`;

  const descRes = await apiCall('setMyDescription', { description: descText });
  console.log('2. Bot Description (Batafsil ma\'lumot):', descRes.ok ? '✅ O\'rnatildi' : `❌ ${descRes.description}`);

  // 3. Set Short Description (Ulashilganda va qisqa ko'rinadigan matn)
  const shortDesc = '⚡ JanGO Delivery — 30 daqiqada tezkor yetkazib berish! Issiq lavashlar, burgerlar va mazali taomlar.';
  const shortRes = await apiCall('setMyShortDescription', { short_description: shortDesc });
  console.log('3. Bot Qisqa Tavsifi:', shortRes.ok ? '✅ O\'rnatildi' : `❌ ${shortRes.description}`);

  // 4. Set Bot Commands
  const cmdRes = await apiCall('setMyCommands', {
    commands: [
      { command: 'start', description: 'Bosh menyu' },
      { command: 'menu', description: 'Taomlar menyusi' },
      { command: 'status', description: 'Oxirgi buyurtma holati' },
      { command: 'aloqa', description: 'Filiallar va aloqa' },
      { command: 'yordam', description: 'Yordam' }
    ]
  });
  console.log('4. Bot buyruqlari (/start, /menu, /status, /aloqa, /yordam):', cmdRes.ok ? '✅ O\'rnatildi' : `❌ ${cmdRes.description}`);

  // 5. Webhooks with secret_token (the Worker rejects updates without it)
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret) {
    const hook = await apiCall('setWebhook', {
      url: `${WEBAPP_URL}/webhook/telegram`,
      secret_token: secret,
      allowed_updates: ['message', 'callback_query']
    });
    console.log('5. Mijoz boti webhook:', hook.ok ? '✅ O\'rnatildi' : `❌ ${hook.description}`);

    const staffToken = process.env.STAFF_BOT_TOKEN;
    if (staffToken) {
      const res = await fetch(`https://api.telegram.org/bot${staffToken}/setWebhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: `${WEBAPP_URL}/webhook/staff-bot`,
          secret_token: secret,
          allowed_updates: ['message', 'callback_query']
        })
      }).then(r => r.json());
      console.log('6. Xodimlar boti webhook:', res.ok ? '✅ O\'rnatildi' : `❌ ${res.description}`);
    }
  } else {
    console.log('5. ⚠️ TELEGRAM_WEBHOOK_SECRET berilmagan: webhooklar o\'rnatilmadi (Worker ularsiz so\'rovlarni rad etadi).');
  }

  console.log('\n🎉 Barcha sozlamalar muvaffaqiyatli yakunlandi!');
}

configureBot().catch(console.error);
