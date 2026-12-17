import { Branch } from '../types';

/** Default branches shown until /api/branches answers (the first one is the default pickup branch). */
export const BRANCHES: Branch[] = [
  {
    id: 'b-buv-markaz',
    nameUz: 'JanGO - Buvayda Markaz (Yangiqo\'rg\'on)',
    nameRu: 'JanGO - Бувайда Центр (Янгикурган)',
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
    nameUz: 'JanGO - Jaloyir filiali',
    nameRu: 'JanGO - Джалаир',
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
    nameUz: 'JanGO - Bachqir filiali',
    nameRu: 'JanGO - Бачкир',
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
    nameUz: 'JanGO - Qum filiali',
    nameRu: 'JanGO - Кум',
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
