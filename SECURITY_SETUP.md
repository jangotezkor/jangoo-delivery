# Xavfsizlik sozlamalari (deploydan oldin majburiy)

Kodda endi hech qanday parol, token yoki demo kod yo'q. Ular Cloudflare secret sifatida saqlanadi.

## 1. Secretlarni o'rnatish

```powershell
npx wrangler secret put BOT_TOKEN
npx wrangler secret put STAFF_BOT_TOKEN
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET   # uzun tasodifiy satr
npx wrangler secret put ADMIN_LOGIN               # masalan: Jangoenter
npx wrangler secret put ADMIN_PASSWORD            # kamida 10 belgi, harf va raqam
```

To'lov shartnomalari tayyor bo'lganda: `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY`, `PAYME_MERCHANT_ID`, `PAYME_KEY`.

## 2. Bazaga migratsiya

```powershell
npx wrangler d1 migrations apply jangoo-db --remote
```

`migrations/0001_security.sql`: sessiyalar, rate-limit, xodimlar boti, Payme va kuryer joylashuvi jadvallari. Eski ochiq tokenlar bekor qilinadi.

## 3. Telegram webhooklarini secret bilan qayta o'rnatish

```powershell
$env:BOT_TOKEN="..."; $env:STAFF_BOT_TOKEN="..."; $env:TELEGRAM_WEBHOOK_SECRET="..."; node bot/configure_bot.js
```

Secret bo'lmasa Worker Telegram so'rovlarini rad etadi (403).

## 4. Birinchi kirish

1. Admin: `ADMIN_LOGIN` / `ADMIN_PASSWORD` bilan kiring, so'ng admin panelda parolni almashtiring.
2. Xodimlar: eski parollar (`jangoo123`, `kuryer123` va h.k.) ochiq e'lon qilingani uchun bloklangan. Admin panelda har bir xodimga yangi parol bering.
3. Xodimlar boti: xodim botga kirib "📱 Raqamni ulashish" tugmasini bosadi. Raqam admin paneldagi xodim profilidagi raqamga mos kelsa, bildirishnomalar keladi.
4. Mijozlar: mijoz botda `/start` bosib telefon raqamini ulashadi, keyin ilovada kirish kodi shu chatga keladi. Buyurtma berish uchun kirish majburiy.

## 5. Tekshirish

```powershell
$env:BASE_URL="https://jangoo-delivery.jangotezkor.workers.dev"; npm run test:security
```

## Rejimlar

- `PAYMENTS_TEST_MODE=true`: ilova ichidagi karta/GPay simulyatsiyasi. Productionda doim `false`.
- `OTP_DEV_MODE=true`: kodni API javobida qaytaradi. Faqat lokal `wrangler dev` uchun.
