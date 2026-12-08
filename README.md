# 🍔 Jangoo Delivery — Multi-Role Fast Food Delivery Platform

`@evosdeliverybot` andozasida restoran va tezkor yetkazib berish xizmatlari uchun yaratilgan to'liq funksional Telegram ilovasi (Telegram Mini App / TWA) va Telegram Bot tizimi.

Ushbu tizimda **3 xil foydalanuvchi roli (RBAC)** to'liq joriy qilingan:
1. 👤 **Mijoz (Customer)** — taom buyurtma qilish, keshbek, jonli kuzatuv.
2. 👨‍🍳 **Restoran (Merchant / Kitchen)** — oshxona buyurtmalarini boshqarish, taomlar stop-listi, filial statistikasi *(Faqat Admin ruxsat berganidan so'ng ishlaydi!)*.
3. 👑 **Boshqaruvchi Admin (Super Admin)** — restoranlarga dostup berish/bloklash, barcha mijozlar bazasi, platforma statistikasi va global menyu nazorati.

---

## 👥 Foydalanuvchi Rollari va Imkoniyatlari

### 1. 👤 Mijoz (Customer)
- **Shaxsiy profil va yetkazish**: Faqat o'ziga tegishli buyurtmalar, manzillar va J-Coins tangalarini ko'radi.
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
  - Mijozning jami sarflagan mablag'i, buyurtmalar soni va J-Coins hisobi.
  - Shubhali yoki nohaq mijozlarni **`[Bloklash / Qayta ochish]`** imkoniyati.
- **To'liq Statistika & Grafiklar (Analytics)**:
  - Platformaning jami tushumi (167+ mln so'm) va o'sish dinamikasi.
  - Haftalik savdo ustunli diagrammasi (Dush - Yak).
  - TOP sotilgan taomlar reytingi (Chizzi Lavash, Cheeseburger, Magic Box).
- **Global Menyu Nazorati**:
  - Yangi taomlar qo'shish (nomi, narxi, tavsifi, toifasi).
  - Butun platforma bo'yicha narxlarni boshqarish va taomlarni o'chirish.

---

## 🌐 Jonli HTTPS Manzili
Dastur hozirda quyidagi jonli HTTPS manzilida internetga ulangan:
👉 **`https://b544f2e5d95465.app.lhr.life`**

---

## 🚀 Ishga Tushirish va Test Qilish

```powershell
cd C:\Users\user\.gemini\antigravity\scratch\jangoo-delivery

# Frontend Dev Server
npm run dev

# Production Build
npm run build

# Telegram Bot va API Server
npm run bot
```

### Rolni almashtirish:
Ilova ochilgandan so'ng ekranning yuqorisidagi yoki Profil bo'limidagi **"Kirish roli"** tugmasini bosing va **Mijoz**, **Restoran** yoki **Admin** rejimlariga bir zumda o'ting!
