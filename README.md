# 🍔 Jangoo Delivery — Multi-Role Fast Food Delivery Platform

`@evosdeliverybot` andozasida restoran va tezkor yetkazib berish xizmatlari uchun yaratilgan to'liq funksional Telegram ilovasi (Telegram Mini App / TWA) va Telegram Bot tizimi.

Ushbu tizimda **3 xil foydalanuvchi roli (RBAC)** to'liq joriy qilingan:
1. 👤 **Mijoz (Customer)** — taom buyurtma qilish, keshbek (hozir arxivda, docs/LOYALTY.md), jonli kuzatuv.
2. 👨‍🍳 **Restoran (Merchant / Kitchen)** — oshxona buyurtmalarini boshqarish, taomlar stop-listi, filial statistikasi *(Faqat Admin ruxsat berganidan so'ng ishlaydi!)*.
3. 👑 **Boshqaruvchi Admin (Super Admin)** — restoranlarga dostup berish/bloklash, barcha mijozlar bazasi, platforma statistikasi va global menyu nazorati.

---

## 👥 Foydalanuvchi Rollari va Imkoniyatlari

### 1. 👤 Mijoz (Customer)
- **Shaxsiy profil va yetkazish**: Faqat o'ziga tegishli buyurtmalar, manzillar va J-Coins tangalarini (hozir arxivda, docs/LOYALTY.md) ko'radi.
- **Tezkor Buyurtma**: Savatga qo'shish, o'lchamlarni tanlash, qo'shimcha pishloq/jalapeno/souslar.
- **Jonli status**: Qabul qilindi ➔ Oshxonada tayyorlanmoqda ➔ Kuryer yo'lda ➔ Yetkazildi.
- **To'lov**: Click Up, Payme, Uzum Bank, Naqd pul.

### 2. 👨‍🍳 Restoran (Restaurant Branch Portal)
- **Admin Ruxsati (Dostup)**: Yangi restoran ro'yxatdan o'tganda yoki filial ochilganda, uning holati `pending` (kutilmoqda) bo'ladi. Faqat Boshqaruvchi Admin ruxsat (dostup) berganidan keyingina filial faoliyat boshlay oladi.
- **Jonli Oshxona Navbati**:
  - `[Oshxonaga berish]` — taom pishirilishini boshlash.
  - `[Kuryerga topshirish]` — kuryer yo'lga chiqqanini belgilash.
  - `[Yetkazildi deb yopish]` — buyurtmani yakunlash.
- **Taomlar & Stop-List**:
  - Har qanday taomni bir bosishda *Bor (Sotuvda ✅)* yoki *Stop-List (Tugagan ⛔)* qilish.
  - Filial narxlarini tahrirlash.
- **Filial Statistikasi**:
  - Bugungi tushum, jami buyurtmalar soni, o'rtacha tayyorlash vaqti va reyting (⭐ 4.9).
- **Filial Sozlamalari**:
  - Ish vaqti, telefon raqami, ochiq/yopiq holati.

### 3. 👑 Boshqaruvchi Admin (Super Admin Portal)
- **Restoranlarga Dostup Berish (Branch Access Control)**:
  - Barcha filiallar monitoringi.
  - Tasdiq kutilayotgan restoranlarga bir bosishda **`[✅ Dostup berish]`** yoki **`[⛔ Bloklash]`**.
- **Mijozlar Boshqaruvi (Customers Directory)**:
  - Barcha foydalanuvchilar ro'yxati, telefon raqamlari, Telegram @username'lari.
  - Mijozning jami sarflagan mablag'i, buyurtmalar soni va J-Coins hisobi (hozir arxivda, docs/LOYALTY.md).
  - Shubhali yoki nohaq mijozlarni **`[Bloklash / Qayta ochish]`** imkoniyati.
- **To'liq Statistika & Grafiklar (Analytics)**:
  - Platformaning jami tushumi (167+ mln so'm) va o'sish dinamikasi.
  - Haftalik savdo ustunli diagrammasi (Dush - Yak).
  - TOP sotilgan taomlar reytingi (Chizzi Lavash, Cheeseburger, Magic Box).
- **Global Menyu Nazorati**:
  - Yangi taomlar qo'shish (nomi, narxi, tavsifi, toifasi).
  - Butun platforma bo'yicha narxlarni boshqarish va taomlarni o'chirish.

---

## 🌐 Jonli Manzil
👉 **`https://jangoo-delivery.jangotezkor.workers.dev`** (Cloudflare Worker + D1 + Telegram webhook)

---

## 🚀 Ishga Tushirish va Test Qilish

```powershell
npm run dev        # Frontend dev server (Vite)
npm run typecheck  # TypeScript tekshiruvi (frontend + worker)
npm run lint       # oxlint
npm run build      # Production build (dist/)
npx wrangler deploy  # Cloudflare'ga deploy (bot webhook ham Worker ichida)
node bot/configure_bot.js  # Bot menyu tugmasi va webhook sozlamalari
```

### Rolni almashtirish:
Ilova ochilgandan so'ng ekranning yuqorisidagi yoki Profil bo'limidagi **"Kirish roli"** tugmasini bosing va **Mijoz**, **Restoran** yoki **Admin** rejimlariga bir zumda o'ting!
