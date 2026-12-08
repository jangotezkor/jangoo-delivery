# 🌐 Jangoo Delivery — Kompyuter O'chganda Ham 24/7 Doimiy Ishlab Turishi Uchun Qo'llanma

Hozirda loyiha sizning kompyuteringizda ishlayotgani uchun kompyuter o'chsa yoki uyqu rejimiga ketsa, dastur to'xtaydi.

Dastur va Telegram botingiz **kompyuter o'chganda ham internetda 24/7/365 to'xtovsiz ishlashi uchun** uni bepul bulutli serverga (Cloud Hosting) joylash kerak. Buni 2 daqiqada qilish mumkin:

---

## 🚀 1-Usul: Vercel (Faqat WebApp Ilova uchun — Eng tez va mutlaqo bepul)

Vercel — dunyodagi eng tezkor bepul veb-xosting bo'lib, unga yuklangan dasturlar hech qachon o'chmaydi.

1. **[Vercel.com](https://vercel.com)** saytiga kiring va bepul ro'yxatdan o'ting (GitHub orqali).
2. Ushbu `jangoo-delivery` papkasini GitHub'ga yuklang (yoki Vercel CLI orqali):
   ```powershell
   npm install -g vercel
   cd C:\Users\user\.gemini\antigravity\scratch\jangoo-delivery
   vercel
   ```
3. Vercel sizga doimiy ishlaydigan bepul HTTPS domen beradi:
   👉 Masalan: `https://jangoo-delivery.vercel.app`
4. Ushbu havolani [@BotFather](https://t.me/BotFather) da `/setmenubutton` orqali botingizga biriktirasiz.
5. Tayyor! Endi kompyuteringiz o'chsa ham, Telegram ilovasi doimiy ishlab turadi.

---

## 🤖 2-Usul: Render.com (Ham WebApp Ilova, ham Telegram Bot uchun — 100% Bepul)

Agar siz Telegram Bot serverini ham 24/7 kompyutersiz ishlatmoqchi bo'lsangiz:

1. **[Render.com](https://render.com)** saytida bepul akkaunt oching.
2. **New +** ➔ **Web Service** ni tanlang.
3. GitHub omboringizni ulang yoki Docker orqali yuklang (loyihada tayyor `render.yaml` va `Dockerfile` bor).
4. Environment Variables (Sozlamalar) qismiga:
   - `BOT_TOKEN`: BotFather bergan token
   - `WEBAPP_URL`: Render bergan HTTPS havola
5. **Create Web Service** tugmasini bosing!
6. Render serverni 24/7 yoqib qo'yadi. Kompyuteringizni xohlagan payt o'chirib qo'yishingiz mumkin.

---

## 🖥️ 3-Usul: Arzon VPS Server (Ubuntu Linux) — Oyiga $3-$4

Agar o'zingizning shaxsiy serveringizda (masalan Vultr, Hetzner, DigitalOcean) to'liq mustaqil boshqarmoqchi bo'lsangiz:

1. Serverga kiring va fayllarni nusxalang:
   ```bash
   git clone <sizning_repo>
   cd jangoo-delivery
   npm install
   npm run build
   ```
2. **PM2** (doimiy fonda ushlab turuvchi) o'rnating:
   ```bash
   npm install -g pm2
   pm2 start bot/server.js --name jangoo
   pm2 startup
   pm2 save
   ```
3. Endi serveringiz qayta ishga tushsa ham, dastur avtomatik o'zi yoqiladi va 24/7 ishlayveradi.
