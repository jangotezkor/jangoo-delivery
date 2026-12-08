import { Category, Product, Story, PromoBanner, Branch, StaffAccount } from '../types';

export const CATEGORIES: Category[] = [
  { id: 'chizzi', nameUz: 'Chizzi C..', nameRu: 'Чиззи Ч..', icon: '🧀', badge: 'Hit' },
  { id: 'aksiyalar', nameUz: 'Aksiyala..', nameRu: 'Акции..', icon: '🏷️', badge: '%' },
  { id: 'yangiliklar', nameUz: 'Novinki', nameRu: 'Новинки', icon: '✨', badge: 'New!' },
  { id: 'lavash', nameUz: 'Lavash', nameRu: 'Лаваш', icon: '🌯' },
  { id: 'shaurma', nameUz: 'Shaurma', nameRu: 'Шаурма', icon: '🥙' },
  { id: 'burger', nameUz: 'Trindwic..', nameRu: 'Триндвич..', icon: '🍔' },
  { id: 'taomlar', nameUz: 'Taom', nameRu: 'Блюда', icon: '🍱' },
  { id: 'gazaklar', nameUz: 'Gazaklar', nameRu: 'Снеки', icon: '🍟' },
  { id: 'ichimliklar', nameUz: 'Ichimlik', nameRu: 'Напитки', icon: '🥤' },
  { id: 'shirinliklar', nameUz: 'Shirinlik', nameRu: 'Десерты', icon: '🍩' },
];

export const STORIES: Story[] = [
  {
    id: 's1',
    titleUz: 'Jangoo Combo',
    titleRu: 'Джангоо Комбо',
    thumbnail: 'https://images.unsplash.com/photo-1561758033-d89a9ad46330?w=200&auto=format&fit=crop&q=80',
    slides: [
      {
        id: 's1_1',
        titleUz: 'Jangoo Super Combo 36 000!',
        titleRu: 'Джангоо Супер Комбо 36 000!',
        subtitleUz: 'Lavash + Fri kartoshkasi + Muzdek Cola atigi 36 000 so\'mga!',
        subtitleRu: 'Лаваш + Картофель фри + Освежающая Кола всего за 36 000 сум!',
        image: 'https://images.unsplash.com/photo-1561758033-d89a9ad46330?w=800&auto=format&fit=crop&q=80',
        actionTextUz: 'Savatga qo\'shish',
        actionTextRu: 'В корзину',
        productId: 'chizzi-1',
      },
      {
        id: 's1_2',
        titleUz: 'Yangi Chizzi Qoplamasi',
        titleRu: 'Новая Чиззи корочка',
        subtitleUz: 'Erib oquvchi Cheddar pishlog\'i har bir tishlamda!',
        subtitleRu: 'Тающий сыр Чеддер в каждом укусе!',
        image: 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=800&auto=format&fit=crop&q=80',
        actionTextUz: 'Sinab ko\'rish',
        actionTextRu: 'Попробовать',
        productId: 'chizzi-2',
      }
    ]
  },
  {
    id: 's2',
    titleUz: '36 000 so\'m',
    titleRu: '36 000 сум',
    thumbnail: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=200&auto=format&fit=crop&q=80',
    slides: [
      {
        id: 's2_1',
        titleUz: 'Jangoo Lavash - Maxsus Narx!',
        titleRu: 'Джангоо Лаваш - Спец цена!',
        subtitleUz: 'Eng sara mol go\'shti va maxsus sous bilan tayyorlangan lavash',
        subtitleRu: 'Лаваш из отборной говядины с фирменным соусом',
        image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=800&auto=format&fit=crop&q=80',
        actionTextUz: 'Buyurtma berish',
        actionTextRu: 'Заказать',
        productId: 'lavash-1',
      }
    ]
  },
  {
    id: 's3',
    titleUz: 'Kids Box',
    titleRu: 'Кидс Бокс',
    thumbnail: 'https://images.unsplash.com/photo-1541592106381-b31e9677c0e5?w=200&auto=format&fit=crop&q=80',
    slides: [
      {
        id: 's3_1',
        titleUz: 'Jangoo Magic Box "One Piece"',
        titleRu: 'Джангоо Мэджик Бокс "One Piece"',
        subtitleUz: 'Bolajonlar uchun mazali burger, sharbat va qiziqarli o\'yinchoq!',
        subtitleRu: 'Вкусный бургер, напиток и коллекционная игрушка для детей!',
        image: 'https://images.unsplash.com/photo-1541592106381-b31e9677c0e5?w=800&auto=format&fit=crop&q=80',
        actionTextUz: 'Tanlash',
        actionTextRu: 'Выбрать',
        productId: 'magic-box-3',
      }
    ]
  },
  {
    id: 's4',
    titleUz: 'J-Coins',
    titleRu: 'J-Монеты',
    thumbnail: 'https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?w=200&auto=format&fit=crop&q=80',
    slides: [
      {
        id: 's4_1',
        titleUz: 'J-Coins bilan 10% gacha keshbek!',
        titleRu: 'Кэшбэк до 10% с J-Coins!',
        subtitleUz: 'Har bir buyurtmadan tangalar to\'plang va keyingi safar tekinga ovqatlaning!',
        subtitleRu: 'Копите баллы с каждого заказа и оплачивайте до 100% чека!',
        image: 'https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?w=800&auto=format&fit=crop&q=80',
        actionTextUz: 'Batafsil',
        actionTextRu: 'Подробнее',
      }
    ]
  },
  {
    id: 's5',
    titleUz: 'Party Box',
    titleRu: 'Пати Бокс',
    thumbnail: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=200&auto=format&fit=crop&q=80',
    slides: [
      {
        id: 's5_1',
        titleUz: 'Katta kompaniya uchun Party Box',
        titleRu: 'Пати Бокс для большой компании',
        subtitleUz: '4 ta Lavash, 2 ta Katta Fri va 1.5L Coca-Cola arzon narxda!',
        subtitleRu: '4 Лаваша, 2 Больших Фри и 1.5L Coca-Cola по супер выгодной цене!',
        image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=800&auto=format&fit=crop&q=80',
        actionTextUz: 'Savatga',
        actionTextRu: 'В корзину',
        productId: 'aksiya-party',
      }
    ]
  }
];

export const PROMO_BANNERS: PromoBanner[] = [
  {
    id: 'b1',
    titleUz: 'Kinder Magic Box 3 "One Piece"',
    titleRu: 'Kinder Magic Box 3 "One Piece"',
    subtitleUz: 'Eksklyuziv One Piece qahramonlari bilan mazali set!',
    subtitleRu: 'Вкусный сет с эксклюзивными героями One Piece!',
    image: 'https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?w=700&auto=format&fit=crop&q=80',
    badgeUz: 'Yangi o\'yinchoqlar',
    badgeRu: 'Новые игрушки',
    tagColor: 'bg-emerald-600',
    buttonTextUz: 'Buyurtma berish',
    buttonTextRu: 'Заказать',
    targetCategoryId: 'yangiliklar'
  },
  {
    id: 'b2',
    titleUz: 'Chizzi Lavash 36 000 so\'m',
    titleRu: 'Чиззи Лаваш 36 000 сум',
    subtitleUz: 'Eritilgan erak pishloqli yangi Chizzi seriyasi!',
    subtitleRu: 'Новая серия Чиззи с тягучим сыром!',
    image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=700&auto=format&fit=crop&q=80',
    badgeUz: 'Faqat ilovada',
    badgeRu: 'Только в приложении',
    tagColor: 'bg-amber-600',
    buttonTextUz: 'Tatib ko\'rish',
    buttonTextRu: 'Попробовать',
    targetCategoryId: 'chizzi'
  },
  {
    id: 'b3',
    titleUz: 'Yarim soatda tez yetkazish',
    titleRu: 'Быстрая доставка за 30 минут',
    subtitleUz: 'Issiq va qarsildoq taomlar uyingizga vaqtida yetadi!',
    subtitleRu: 'Горячая и хрустящая еда вовремя у вашей двери!',
    image: 'https://images.unsplash.com/photo-1561758033-d89a9ad46330?w=700&auto=format&fit=crop&q=80',
    badgeUz: 'Tezkor kuryer',
    badgeRu: 'Экспресс курьер',
    tagColor: 'bg-green-700',
    buttonTextUz: 'Menyuni ko\'rish',
    buttonTextRu: 'В меню',
    targetCategoryId: 'lavash'
  }
];

export const COMMON_ADDONS = [
  { id: 'add_cheese', nameUz: 'Qo\'shimcha Cheddar pishlog\'i', nameRu: 'Дополнительный сыр Чеддер', price: 4000 },
  { id: 'add_jalapeno', nameUz: 'Achchiq Jalapeno qalampiri', nameRu: 'Острый халапеньо', price: 3000 },
  { id: 'add_sauce_garlic', nameUz: 'Sarimsoqli sous', nameRu: 'Чесночный соус', price: 3000 },
  { id: 'add_sauce_cheese', nameUz: 'Pishloqli sous', nameRu: 'Сырный соус', price: 3500 },
  { id: 'add_crispy_onion', nameUz: 'Qovurilgan piyozcha', nameRu: 'Хрустящий лучок', price: 2500 },
];

export const STANDARD_SIZES = [
  { id: 'size_std', nameUz: 'Standart', nameRu: 'Стандарт', priceDelta: 0 },
  { id: 'size_big', nameUz: 'Katta (+20%)', nameRu: 'Большой (+20%)', priceDelta: 6000 },
  { id: 'size_mega', nameUz: 'Mega (+40%)', nameRu: 'Мега (+40%)', priceDelta: 12000 },
];

export const PRODUCTS: Product[] = [
  // CHIZZI CHIZZ
  {
    id: 'chizzi-1',
    categoryId: 'chizzi',
    titleUz: 'Chizzi Lavash Standart',
    titleRu: 'Чиззи Лаваш Стандарт',
    descriptionUz: 'Shirali mol go\'shti, erigan Cheddar pishlog\'i, pomidor, qarsildoq chipslar va maxsus Chizzi sousi',
    descriptionRu: 'Сочная говядина, тающий сыр Чеддер, томаты, хрустящие чипсы и фирменный соус Чиззи',
    price: 36000,
    oldPrice: 42000,
    image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=600&auto=format&fit=crop&q=80',
    badge: 'chizzi',
    badgeTextUz: 'Chizzi Chizz',
    badgeTextRu: 'Чиззи Чизз',
    sizes: STANDARD_SIZES,
    addons: COMMON_ADDONS,
    calories: 680,
    weight: '340g'
  },
  {
    id: 'chizzi-2',
    categoryId: 'chizzi',
    titleUz: 'Chizzi Burger Max',
    titleRu: 'Чиззи Бургер Макс',
    descriptionUz: 'Ikki qavatli mol go\'shti kotleti, ikki karra Cheddar pishlog\'i, marinadlangan bodring va xantal sousi',
    descriptionRu: 'Двойная котлета из говядины, двойной Чеддер, соленые огурчики и горчичный соус',
    price: 38000,
    oldPrice: 44000,
    image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80',
    badge: 'hit',
    badgeTextUz: 'Xit Savdo',
    badgeTextRu: 'Хит продаж',
    sizes: STANDARD_SIZES,
    addons: COMMON_ADDONS,
    calories: 720,
    weight: '320g'
  },
  {
    id: 'chizzi-3',
    categoryId: 'chizzi',
    titleUz: 'Chizzi Shaurma',
    titleRu: 'Чиззи Шаурма',
    descriptionUz: 'Tandirda qizartirilgan lavash, mayin tovuq filesi, bodring, pomidor va qaynoq pishloqli qoplama',
    descriptionRu: 'Хрустящий лаваш, нежное куриное филе, огурцы, томаты и горячая сырная шапка',
    price: 32000,
    image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=600&auto=format&fit=crop&q=80',
    badge: 'chizzi',
    badgeTextUz: 'Yangi',
    badgeTextRu: 'Новинка',
    sizes: STANDARD_SIZES,
    addons: COMMON_ADDONS,
    calories: 590,
    weight: '310g'
  },
  {
    id: 'chizzi-4',
    categoryId: 'chizzi',
    titleUz: 'Chizzi Strips Box (4 dona)',
    titleRu: 'Чиззи Стрипсы Бокс (4 шт)',
    descriptionUz: 'Qarsildoq tovuq filesi, Cheddar pishloqli sous va fri kartoshkasi bilan',
    descriptionRu: 'Хрустящее куриное филе с сырным соусом Чеддер и картофелем фри',
    price: 28000,
    image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=600&auto=format&fit=crop&q=80',
    badge: 'hit',
    badgeTextUz: 'Qarsildoq',
    badgeTextRu: 'Хрустящий',
    addons: COMMON_ADDONS,
    calories: 510,
    weight: '260g'
  },

  // AKSIYALAR
  {
    id: 'magic-box-3',
    categoryId: 'aksiyalar',
    titleUz: 'Kinder Magic Box 3 One Piece',
    titleRu: 'Kinder Magic Box 3 One Piece',
    descriptionUz: 'Jangoo Burger/Lavash mini + Fri kartoshkasi + Sharbat 0.2L + Asl One Piece kolleksiya o\'yinchog\'i!',
    descriptionRu: 'Мини бургер/лаваш + Картофель фри + Сок 0.2L + Оригинальная игрушка One Piece!',
    price: 44000,
    oldPrice: 55000,
    image: 'https://images.unsplash.com/photo-1541592106381-b31e9677c0e5?w=600&auto=format&fit=crop&q=80',
    badge: 'discount',
    badgeTextUz: 'Aksiya %',
    badgeTextRu: 'Акция %',
    calories: 610,
    weight: '400g'
  },
  {
    id: 'magic-box-4',
    categoryId: 'aksiyalar',
    titleUz: 'Kinder Magic Box 4 One Piece',
    titleRu: 'Kinder Magic Box 4 One Piece',
    descriptionUz: 'Tovuqli stripslar (3 dona) + Fri kartoshkasi + Pepsi 0.25L + Yangi One Piece figuralari',
    descriptionRu: 'Куриные стрипсы (3 шт) + Картофель фри + Пепси 0.25L + Новые фигурки One Piece',
    price: 46000,
    oldPrice: 58000,
    image: 'https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?w=600&auto=format&fit=crop&q=80',
    badge: 'discount',
    badgeTextUz: 'Sovg\'ali',
    badgeTextRu: 'С подарком',
    calories: 630,
    weight: '410g'
  },
  {
    id: 'aksiya-party',
    categoryId: 'aksiyalar',
    titleUz: 'Mega Jangoo Party Box',
    titleRu: 'Мега Джангоо Пати Бокс',
    descriptionUz: '3 ta Jangoo Lavash Standart + 2 ta Fri kartoshkasi + 1.5L Coca-Cola + 3 xil sous bepul!',
    descriptionRu: '3 Джангоо Лаваша Стандарт + 2 Картофеля фри + 1.5L Кола + 3 соуса бесплатно!',
    price: 135000,
    oldPrice: 165000,
    image: 'https://images.unsplash.com/photo-1561758033-d89a9ad46330?w=600&auto=format&fit=crop&q=80',
    badge: 'discount',
    badgeTextUz: '-20% Chegirma',
    badgeTextRu: '-20% Скидка',
    calories: 1850,
    weight: '1450g'
  },

  // YANGILIKLAR (NOVINKI)
  {
    id: 'new-trindwich',
    categoryId: 'yangiliklar',
    titleUz: 'Jangoo Trindwich Jalapeno',
    titleRu: 'Джангоо Триндвич Халапеньо',
    descriptionUz: 'Uchburchak tost nonida pishirilgan achchiq go\'shtli sendvich, pomidor va erigan pishloq',
    descriptionRu: 'Острый сэндвич в треугольном тостовом хлебе с говядиной, томатами и сыром',
    price: 33000,
    image: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=600&auto=format&fit=crop&q=80',
    badge: 'new',
    badgeTextUz: 'Yangi Ta\'m',
    badgeTextRu: 'Новый вкус',
    sizes: STANDARD_SIZES,
    addons: COMMON_ADDONS,
    calories: 520,
    weight: '280g'
  },
  {
    id: 'new-roll',
    categoryId: 'yangiliklar',
    titleUz: 'Crispy Mozzarella Roll',
    titleRu: 'Криспи Моцарелла Ролл',
    descriptionUz: 'Ustirib pishirilgan tovuq filesi, cho\'ziluvchan motsarella va BBQ sousi',
    descriptionRu: 'Нежное куриное филе, тянущаяся моцарелла и фирменный соус барбекю',
    price: 35000,
    image: 'https://images.unsplash.com/photo-1509722747041-616f39b57569?w=600&auto=format&fit=crop&q=80',
    badge: 'new',
    badgeTextUz: 'Premial',
    badgeTextRu: 'Премиум',
    addons: COMMON_ADDONS,
    calories: 560,
    weight: '300g'
  },

  // LAVASH
  {
    id: 'lavash-1',
    categoryId: 'lavash',
    titleUz: 'Jangoo Lavash Go\'shtli',
    titleRu: 'Джангоо Лаваш Мясной',
    descriptionUz: 'Yupqa xamir, mayin tanlangan mol go\'shti, bodring, pomidor, qarsildoq chipslar va mualliflik sousi',
    descriptionRu: 'Тонкое тесто, отборная говядина, огурцы, томаты, чипсы и авторский соус',
    price: 36000,
    image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=600&auto=format&fit=crop&q=80',
    badge: 'hit',
    badgeTextUz: 'Klassik',
    badgeTextRu: 'Классика',
    sizes: STANDARD_SIZES,
    addons: COMMON_ADDONS,
    calories: 630,
    weight: '330g'
  },
  {
    id: 'lavash-2',
    categoryId: 'lavash',
    titleUz: 'Jangoo Lavash Sirli (Pishloqli)',
    titleRu: 'Джангоо Лаваш Сырный',
    descriptionUz: 'Mol go\'shti, ko\'p miqdorda Gauda va Cheddar pishlog\'i, yangi pomidor va pishloqli sous',
    descriptionRu: 'Говядина, двойная порция сыра Гауда и Чеддер, свежие томаты и сырный соус',
    price: 40000,
    image: 'https://images.unsplash.com/photo-1561758033-d89a9ad46330?w=600&auto=format&fit=crop&q=80',
    badge: 'hit',
    badgeTextUz: 'Pishloqli',
    badgeTextRu: 'Сырный',
    sizes: STANDARD_SIZES,
    addons: COMMON_ADDONS,
    calories: 690,
    weight: '350g'
  },
  {
    id: 'lavash-3',
    categoryId: 'lavash',
    titleUz: 'Jangoo Lavash Achchiq (Spicy)',
    titleRu: 'Джангоо Лаваш Острый',
    descriptionUz: 'Achchiq sevuvchilar uchun: mol go\'shti, Jalapeno qalampiri va achchiq Chili sousi',
    descriptionRu: 'Для любителей острого: говядина, перчик халапеньо и пикантный чили соус',
    price: 37000,
    image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=600&auto=format&fit=crop&q=80',
    sizes: STANDARD_SIZES,
    addons: COMMON_ADDONS,
    calories: 640,
    weight: '330g'
  },
  {
    id: 'lavash-4',
    categoryId: 'lavash',
    titleUz: 'Jangoo Lavash Tovuqli',
    titleRu: 'Джангоо Лаваш Куриный',
    descriptionUz: 'Yupqa xamirda marinadlangan mayin tovuq go\'shti, fri kartoshkasi va oq sarimsoqli sous',
    descriptionRu: 'Нежная маринованная курочка, картофель фри и чесночный белый соус',
    price: 32000,
    image: 'https://images.unsplash.com/photo-1509722747041-616f39b57569?w=600&auto=format&fit=crop&q=80',
    sizes: STANDARD_SIZES,
    addons: COMMON_ADDONS,
    calories: 580,
    weight: '320g'
  },
  {
    id: 'lavash-5',
    categoryId: 'lavash',
    titleUz: 'Jangoo Fit Lavash (Fitnes)',
    titleRu: 'Джанgoо Фит Лаваш',
    descriptionUz: 'Kam kaloriyali tovuq filesi, aysberg salat barglari, bodring, pomidor va yengil yogurtli sous',
    descriptionRu: 'Низкокалорийное филе, листья айсберга, свежие овощи и легкий йогуртовый соус',
    price: 34000,
    image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=600&auto=format&fit=crop&q=80',
    sizes: STANDARD_SIZES,
    addons: COMMON_ADDONS,
    calories: 420,
    weight: '300g'
  },

  // SHAURMA
  {
    id: 'shaurma-1',
    categoryId: 'shaurma',
    titleUz: 'Shaurma Katta Go\'shtli',
    titleRu: 'Шаурма Большая Мясная',
    descriptionUz: 'Pita nonida mol go\'shti, yangi bodring, pomidor va an\'anaviy sharqona ziravorlar',
    descriptionRu: 'В пите с сочной говядиной, свежими огурцами, томатами и восточными пряностями',
    price: 34000,
    image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=600&auto=format&fit=crop&q=80',
    sizes: STANDARD_SIZES,
    addons: COMMON_ADDONS,
    calories: 610,
    weight: '320g'
  },
  {
    id: 'shaurma-2',
    categoryId: 'shaurma',
    titleUz: 'Shaurma Tovuqli Standart',
    titleRu: 'Шаурма Куриная Стандарт',
    descriptionUz: 'Pita nonida yangi pishirilgan tovuq filesi va yengil sous',
    descriptionRu: 'Ароматное филе курочки в пите с легким фирменным соусом',
    price: 29000,
    image: 'https://images.unsplash.com/photo-1509722747041-616f39b57569?w=600&auto=format&fit=crop&q=80',
    sizes: STANDARD_SIZES,
    addons: COMMON_ADDONS,
    calories: 530,
    weight: '290g'
  },

  // BURGER & SENDVICH (TRINDWICH)
  {
    id: 'burger-1',
    categoryId: 'burger',
    titleUz: 'Jangoo Double Cheeseburger',
    titleRu: 'Джангоо Дабл Чизбургер',
    descriptionUz: 'Kunjutli yumshoq bulochka, 2 ta mol go\'shti kotleti, 2 ta Cheddar pishlog\'i, Aysberg va tuzlangan bodring',
    descriptionRu: 'Булочка с кунжутом, две сочные говяжьи котлеты, два ломтика Чеддера, айсберг и огурчики',
    price: 42000,
    image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80',
    badge: 'hit',
    badgeTextUz: 'Xit',
    badgeTextRu: 'Хит',
    sizes: STANDARD_SIZES,
    addons: COMMON_ADDONS,
    calories: 780,
    weight: '340g'
  },
  {
    id: 'burger-2',
    categoryId: 'burger',
    titleUz: 'Jangoo Chiken Burger',
    titleRu: 'Джангоо Чикен Бургер',
    descriptionUz: 'Qarsildoq tovuq filesi, yangi aysberg salat bargi, mayonez va kunjutli non',
    descriptionRu: 'Хрустящее куриное филе, свежий салат айсберг, майонез и булочка с кунжутом',
    price: 31000,
    image: 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=600&auto=format&fit=crop&q=80',
    addons: COMMON_ADDONS,
    calories: 540,
    weight: '270g'
  },
  {
    id: 'burger-3',
    categoryId: 'burger',
    titleUz: 'Jangoo Trindwich Classic',
    titleRu: 'Джангоо Триндвич Классик',
    descriptionUz: 'Uchburchak tost nonida tovuq go\'shti, qovurilgan pishloq, pomidor va maxsus sous',
    descriptionRu: 'Треугольный тост с курочкой, сыром, томатами и фирменным соусом',
    price: 29000,
    image: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=600&auto=format&fit=crop&q=80',
    addons: COMMON_ADDONS,
    calories: 490,
    weight: '260g'
  },

  // TAOMLAR (BOX / PLATES)
  {
    id: 'taom-1',
    categoryId: 'taomlar',
    titleUz: 'Jangoo Doner Tarelka (Go\'shtli)',
    titleRu: 'Джангоо Донер Тарелка (Мясная)',
    descriptionUz: 'Mol go\'shti bo\'laklari, guruch yoki fri kartoshkasi, yangi sabzavotli salat, lavash non va souslar',
    descriptionRu: 'Ломтики говядины, рис или фри, свежий салат, кусочки лаваша и соусы',
    price: 49000,
    image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=600&auto=format&fit=crop&q=80',
    badge: 'hit',
    badgeTextUz: 'To\'yimli',
    badgeTextRu: 'Сытно',
    calories: 820,
    weight: '480g'
  },
  {
    id: 'taom-2',
    categoryId: 'taomlar',
    titleUz: 'Jangoo Strips Tarelka (Tovuqli)',
    titleRu: 'Джангоо Стрипс Тарелка',
    descriptionUz: '5 dona qarsildoq tovuq stripslari, fri kartoshkasi, karam salati va sarimsoqli sous',
    descriptionRu: '5 хрустящих стрипсов, картофель фри, салат коул слоу и соус',
    price: 43000,
    image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=600&auto=format&fit=crop&q=80',
    calories: 740,
    weight: '420g'
  },

  // GAZAKLAR
  {
    id: 'gazak-1',
    categoryId: 'gazaklar',
    titleUz: 'Fri Kartoshkasi Katta',
    titleRu: 'Картофель Фри Большой',
    descriptionUz: 'Tillarang, qarsildoq va issiq fri kartoshkasi',
    descriptionRu: 'Золотистый, хрустящий и горячий картофель фри',
    price: 18000,
    image: 'https://images.unsplash.com/photo-1576107232684-1279f3908594?w=600&auto=format&fit=crop&q=80',
    calories: 380,
    weight: '160g'
  },
  {
    id: 'gazak-2',
    categoryId: 'gazaklar',
    titleUz: 'Qishloqcha Kartoshka (Derevenskiy)',
    titleRu: 'Картофель по-деревенски',
    descriptionUz: 'Ziravorlar bilan qovurilgan po\'stloqli xushbo\'y kartoshka bo\'laklari',
    descriptionRu: 'Ароматные дольки картофеля со специями',
    price: 20000,
    image: 'https://images.unsplash.com/photo-1630384060421-cb20d0e0649d?w=600&auto=format&fit=crop&q=80',
    calories: 410,
    weight: '170g'
  },
  {
    id: 'gazak-3',
    categoryId: 'gazaklar',
    titleUz: 'Nuggetslar (6 dona)',
    titleRu: 'Наггетсы (6 шт)',
    descriptionUz: 'Tovuq go\'shtidan tayyorlangan qarsildoq nuggetslar',
    descriptionRu: 'Хрустящие куриные наггетсы',
    price: 22000,
    image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=600&auto=format&fit=crop&q=80',
    calories: 340,
    weight: '150g'
  },

  // ICHIMLIKLAR
  {
    id: 'drink-1',
    categoryId: 'ichimliklar',
    titleUz: 'Coca-Cola 0.5L',
    titleRu: 'Кока-Кола 0.5L',
    descriptionUz: 'Muzdek gazlangan tetiklantiruvchi ichimlik',
    descriptionRu: 'Освежающий газированный напиток',
    price: 9000,
    image: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&auto=format&fit=crop&q=80',
    calories: 210,
    weight: '0.5L'
  },
  {
    id: 'drink-2',
    categoryId: 'ichimliklar',
    titleUz: 'Jangoo Fresh Moxito',
    titleRu: 'Джангоо Фреш Мохито',
    descriptionUz: 'Laym, yangi yalpiz va muzdek gazli suv bilan tayyorlangan sergaklantiruvchi ichimlik',
    descriptionRu: 'Освежающий мохито с лаймом, мятой и льдом',
    price: 16000,
    image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=600&auto=format&fit=crop&q=80',
    calories: 140,
    weight: '0.4L'
  },
  {
    id: 'drink-3',
    categoryId: 'ichimliklar',
    titleUz: 'Yalpizli Ayron 0.5L',
    titleRu: 'Мятный Айран 0.5L',
    descriptionUz: 'Taom hazmini yaxshilovchi milliy salqin ayron',
    descriptionRu: 'Освежающий национальный айран с мятой',
    price: 7000,
    image: 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=600&auto=format&fit=crop&q=80',
    calories: 90,
    weight: '0.5L'
  },

  // SHIRINLIKLAR
  {
    id: 'dessert-1',
    categoryId: 'shirinliklar',
    titleUz: 'Jangoo Shokoladli Donut',
    titleRu: 'Джангоо Шоколадный Пончик',
    descriptionUz: 'Havorang sirlangan, ichi shokolad kremli yumshoq ponchik',
    descriptionRu: 'Воздушный пончик с шоколадной начинкой и глазурью',
    price: 15000,
    image: 'https://images.unsplash.com/photo-1527515637462-cff94eecc1ac?w=600&auto=format&fit=crop&q=80',
    calories: 320,
    weight: '90g'
  },
  {
    id: 'dessert-2',
    categoryId: 'shirinliklar',
    titleUz: 'Nyu-York Chizkeyk',
    titleRu: 'Нью-Йорк Чизкейк',
    descriptionUz: 'Klassik qaymoqli pishloqli nozik desert',
    descriptionRu: 'Классический нежный сливочный чизкейк',
    price: 24000,
    image: 'https://images.unsplash.com/photo-1533134242443-d4fd215305ad?w=600&auto=format&fit=crop&q=80',
    calories: 390,
    weight: '130g'
  }
];

export const BRANCHES: Branch[] = [
  {
    id: 'b-buv-markaz',
    nameUz: 'Jangoo - Buvayda Markaz (Yangiqo\'rg\'on)',
    nameRu: 'Джангоо - Бувайда Центр (Янгикурган)',
    addressUz: 'Buvayda tumani, Yangiqo\'rg\'on shaharchasi, Mustaqillik shoh ko\'chasi, 1',
    addressRu: 'Бувайдинский район, п. Янгикурган, проспект Мустакиллик, 1',
    distance: '0.8 km',
    workHours: '09:00 - 02:00',
    isOpen: true,
    status: 'active',
    phone: '+998 (73) 542-10-20',
    managerName: 'Rustamjon Karimov',
    totalRevenue: 64500000,
    totalOrders: 1142,
    rating: 4.9
  },
  {
    id: 'b-jaloyir',
    nameUz: 'Jangoo - Jaloyir filiali',
    nameRu: 'Джангоо - Джалаир',
    addressUz: 'Buvayda tumani, Jaloyir MFY, Farg\'ona yo\'li, 15',
    addressRu: 'Бувайдинский район, ССГ Джалаир, Ферганская трасса, 15',
    distance: '2.4 km',
    workHours: '10:00 - 24:00',
    isOpen: true,
    status: 'active',
    phone: '+998 (73) 542-20-30',
    managerName: 'Jasurbek Aliyev',
    totalRevenue: 42100000,
    totalOrders: 680,
    rating: 4.8
  },
  {
    id: 'b-bachqir',
    nameUz: 'Jangoo - Bachqir filiali',
    nameRu: 'Джангоо - Бачкир',
    addressUz: 'Buvayda tumani, Yuqori Bachqir MFY, Markaziy ko\'cha, 7',
    addressRu: 'Бувайдинский район, Верхний Бачкир, ул. Центральная, 7',
    distance: '4.1 km',
    workHours: '09:00 - 23:00',
    isOpen: true,
    status: 'active',
    phone: '+998 (73) 542-33-11',
    managerName: 'Nodirbek Yusupov',
    totalRevenue: 31500000,
    totalOrders: 420,
    rating: 4.7
  },
  {
    id: 'b-qum',
    nameUz: 'Jangoo - Qum filiali',
    nameRu: 'Джангоо - Кум',
    addressUz: 'Buvayda tumani, Qum qishlog\'i, Tinchlik ko\'chasi, 22',
    addressRu: 'Бувайдинский район, с. Кум, ул. Тинчлик, 22',
    distance: '5.6 km',
    workHours: '10:00 - 23:00',
    isOpen: false,
    status: 'pending', // Awaiting Admin approval!
    phone: '+998 (73) 542-44-55',
    managerName: 'Otabek Soliyev',
    totalRevenue: 0,
    totalOrders: 0,
    rating: 5.0
  }
];

export const MOCK_CUSTOMERS = [
  {
    id: 101,
    name: 'Azizbek Rahimov',
    phone: '+998 (90) 123-45-67',
    username: 'aziz_tg',
    coins: 14500,
    totalSpent: 420000,
    ordersCount: 8,
    isBlocked: false,
    registeredAt: '2026-10-12'
  },
  {
    id: 102,
    name: 'Madina Umarova',
    phone: '+998 (97) 777-88-99',
    username: 'madina_u',
    coins: 8200,
    totalSpent: 650000,
    ordersCount: 14,
    isBlocked: false,
    registeredAt: '2026-10-25'
  },
  {
    id: 103,
    name: 'Bekzod Toshmatov',
    phone: '+998 (99) 333-22-11',
    username: 'bekzod_t',
    coins: 2000,
    totalSpent: 125000,
    ordersCount: 2,
    isBlocked: false,
    registeredAt: '2026-11-05'
  },
  {
    id: 104,
    name: 'Shohruh Mirzayev',
    phone: '+998 (93) 444-55-66',
    username: 'shoh_m',
    coins: 0,
    totalSpent: 45000,
    ordersCount: 1,
    isBlocked: true, // Blocked by admin
    registeredAt: '2026-11-18'
  }
];

export const MOCK_STAFF_ACCOUNTS: StaffAccount[] = [
  {
    id: 'staff-1',
    role: 'restaurant',
    name: 'Jangoo Buvayda Markaz Oshxonasi',
    login: 'rest_buvayda',
    pass: 'buvayda123',
    phone: '+998 (73) 542-10-20',
    branchId: 'b-buv-markaz',
    branchName: 'Jangoo - Buvayda Markaz',
    createdAt: '2026-11-01',
    isActive: true
  },
  {
    id: 'staff-2',
    role: 'restaurant',
    name: 'Jangoo Jaloyir Oshxonasi',
    login: 'rest_jaloyir',
    pass: 'jangoo123',
    phone: '+998 (73) 542-20-30',
    branchId: 'b-jaloyir',
    branchName: 'Jangoo - Jaloyir filiali',
    createdAt: '2026-11-05',
    isActive: true
  },
  {
    id: 'staff-3',
    role: 'courier',
    name: 'Rustam Ergashov (Buvayda Kuryer #K-704)',
    login: 'kuryer_rustam',
    pass: 'kuryer123',
    phone: '+998 (90) 888-77-66',
    createdAt: '2026-11-10',
    isActive: true
  },
  {
    id: 'staff-4',
    role: 'courier',
    name: 'Jasur Bekzodov (Buvayda Kuryer #K-705)',
    login: 'kuryer_jasur',
    pass: 'kuryer123',
    phone: '+998 (93) 111-22-33',
    createdAt: '2026-11-15',
    isActive: true
  }
];
