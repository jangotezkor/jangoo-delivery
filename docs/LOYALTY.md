# Keshbek va J-Coin (arxivda)

Funksiya o'chirilmagan, faqat bitta kalit bilan yashirilgan: `LOYALTY_ENABLED` (`wrangler.jsonc` > `vars`).
`"true"` dan boshqa har qanday qiymat (yoki kalitning yo'qligi) o'chiq degani.

## O'chiq holatda nima arxivlangan

- Mijoz ilovasida J-Coin va keshbek matnlari, balans kartasi, savatda coin bilan to'lash yashirin.
- Keshbek yoki J-Coin tilga olingan hikoya va bannerlar mijozga ko'rsatilmaydi (admin panelda qoladi).
- Yangi mijozga 0 coin, yangi keshbek yozilmaydi, admin bonus bera olmaydi (409 `LOYALTY_DISABLED`).
- Eski ilova coin bilan buyurtma yuborsa, 409 `LOYALTY_DISABLED`, hech narsa yozilmaydi.
- Bekor qilishda coin qaytishi, qayta tiklashda yechilishi va keshbekni qaytarib olish ishlayveradi.
- Kod, jadval, ustun va balanslar bazada saqlanadi.

## Yoqish va o'chirish

`wrangler.jsonc` da `"LOYALTY_ENABLED": "true"` (o'chirish uchun `"false"`), keyin:

```
npm run build
npx wrangler deploy
```

Faqat fayl o'zgartirilsin: Cloudflare dashboard'dagi qiymat keyingi deployda `wrangler.jsonc` bilan almashadi.
`LOYALTY_ENABLED` ni `.dev.vars` ga yozmang (ikkinchi manba bo'ladi).

### Yoqishdan oldin

- `npm run test:loyalty:on` (tartib quyida).
- Admin panelda keshbek foizini tekshiring.
- Hikoyalardagi "5%", "10%", "30%" kabi matnlar haqiqiy foizga mosligini tekshiring (onboarding'dagi 5% ham qattiq yozilgan).

### Yoqilgach

- `/api/settings` da `loyaltyEnabled:true`, ilovani qayta oching, sinov buyurtmasi bering.
- Bot tavsifi kerak bo'lsa: `node bot/configure_bot.js` (u webhook va buyruqlarni ham qayta o'rnatadi).

## O'chirilgan holatda deploy qilish

1. Deploydan oldin jonli D1'da faqat o'qish:

```sql
SELECT status, COUNT(*) FROM orders WHERE status NOT IN ('completed','cancelled') GROUP BY status;
SELECT id, title_uz, slides_json FROM stories;
SELECT id, title_uz, subtitle_uz, badge_uz FROM banners;
SELECT id, title_uz FROM products WHERE lower(title_uz||' '||COALESCE(description_uz,'')) LIKE '%keshb%' OR lower(COALESCE(description_uz,'')) LIKE '%coin%';
SELECT code, description_uz FROM promo_codes WHERE lower(description_uz) LIKE '%keshb%' OR lower(description_uz) LIKE '%coin%';
```

   Taom va promokod matnlari avtomatik yashirilmaydi; topilsa admin panelda tahrirlanadi.

2. Faol buyurtma yo'q paytda (02:00 dan keyin) deploy qiling: o'chirilgunga qadar berilgan, hali yetkazilmagan
   buyurtmaga keshbek yozilmaydi. Build unutilsa eski `dist/` ketadi: server o'chiq, UI eski bo'lib qoladi.
3. Tekshirish: `/api/settings` da `loyaltyEnabled:false`; telefonda menyu, savat, profil; mijoz boti profilidagi
   tavsif (avval `configure_bot.js` yurgizilgan bo'lsa keshbek qatori qolgan bo'lishi mumkin).
4. Jonli saytda yordam telefoni hali namuna raqam bo'lsa (+998 90 000 00 00), deploydan oldin egasiga ayting.

## Xavflar

- Eski Worker versiyasiga **rollback keshbekni qayta yoqadi**, chunki u kalitni bilmaydi.
- `/api/settings` brauzerda bir necha daqiqa keshlanadi: almashtirilgach eski ko'rinish qisqa vaqt qolishi mumkin,
  pul tomonini server himoya qiladi.
- Yetkazilgan buyurtma o'chiq paytda xato bekor qilinib qayta tiklansa, olingan keshbek qaytib yozilmaydi.
- O'chiq paytda ro'yxatdan o'tganlarga keyin 10 000 avtomatik berilmaydi. O'chiqda berilib, yoqilgach
  yetkazilgan buyurtma keshbek oladi.

## Testlar

Bir xil lokal D1, faqat localhost:

```
npm run build
npx wrangler dev --var OTP_DEV_MODE:true --var LOYALTY_ENABLED:true
  npm run test:rules, test:promo, test:admin, test:courier, test:loyalty:seed
npx wrangler dev --var OTP_DEV_MODE:true --var LOYALTY_ENABLED:false
  npm run test:loyalty, test:rules, test:promo, test:admin, test:courier
npx wrangler dev --var OTP_DEV_MODE:true --var LOYALTY_ENABLED:true
  npm run test:loyalty:on
```

`test:loyalty` har `seed` dan keyin bir marta yuradi. Telegram tekshiruvi uchun `TELEGRAM_WEBHOOK_SECRET` env kerak.
Admin login 429 bersa, kuting.
