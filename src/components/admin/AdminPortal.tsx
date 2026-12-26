import React, { useState, useMemo } from 'react';
import { 
  ShieldAlert, 
  Building, 
  CheckCircle, 
  XCircle, 
  Plus, 
  Search, 
  Trash2, 
  Lock, 
  Unlock, 
  Edit2, 
  Check, 
  Upload, 
  LogOut, 
  ChefHat, 
  Bike, 
  KeyRound, 
  Copy, 
  User, 
  Eye, 
  EyeOff, 
  AlertCircle,
  Sun,
  Moon,
  TrendingUp,
  Smartphone,
  Settings,
  Ticket,
  RefreshCw,
  Zap,
  Activity,
  Menu,
  Terminal,
  X,
  Map,
  ListFilter
} from 'lucide-react';
import { useApp, CustomerData, generateStaffPassword } from '../../context/AppContext';
import { setStaffToken } from '../../utils/apiAuth';
import { Product, PromoBanner, Story, Category, StaffAccount, OrderStatus, Branch } from '../../types';
import { DevOpsConsole } from './DevOpsConsole';
import { DispecherMap } from './DispecherMap';

export const AdminPortal: React.FC = () => {
  const { 
    isAdminLoggedIn,
    loginAdmin,
    logoutToCustomer,
    setCurrentRole,
    theme,
    toggleTheme,
    branches, 
    approveBranch, 
    blockBranch, 
    addBranch,
    updateBranch,
    deleteBranch,
    customers, 
    toggleCustomerBlock,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    bonusCustomerCoins,
    products, 
    addProduct,
    updateProduct,
    deleteProduct, 
    toggleProductStock,
    banners,
    updateBanner,
    addBanner,
    deleteBanner,
    stories,
    updateStory,
    addStory,
    deleteStory,
    adminStats,
    categories,
    addCategory,
    updateCategory,
    deleteCategory,
    staffAccounts,
    addStaffAccount,
    updateStaffAccount,
    deleteStaffAccount,
    toggleStaffAccountStatus,
    resetStaffPassword,
    orders,
    updateOrderStatus,
    adminUpdateOrder,
    cancelOrder,
    deleteOrder,
    appSettings,
    updateAppSettings,
    promoCodes,
    addPromoCode,
    deletePromoCode,
    togglePromoCodeStatus,
    generatePromoCode,
    auditLogs,
    clearAuditLogs,
    profitForecast,
    activeBranchId,
    setActiveBranchId
  } = useApp();

  // If Admin is not authenticated yet, show the secure login screen
  const [adminLoginInput, setAdminLoginInput] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // New Admin Credentials state
  const [adminNewLogin, setAdminNewLogin] = useState('');
  const [adminCurrentPass, setAdminCurrentPass] = useState('');
  const [adminNewPass, setAdminNewPass] = useState('');

  type AdminTab = 
    | 'omni_view'
    | 'orders_cms'
    | 'promos_cms'
    | 'profit_forecast'
    | 'staff_cms'
    | 'menu_cms'
    | 'categories_cms'
    | 'settings_cms'
    | 'devops_console'
    | 'audit_logs'
    | 'banners_cms'
    | 'stories_cms'
    | 'branches'
    | 'customers';

  const [activeTab, setActiveTab] = useState<AdminTab>('omni_view');
  const [isCornerMenuOpen, setIsCornerMenuOpen] = useState(false);
  
  // Omni-View simulator role switcher
  const [omniRole, setOmniRole] = useState<'customer' | 'restaurant' | 'courier'>('customer');

  // Search states
  const [productSearch, setProductSearch] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [staffSearch, setStaffSearch] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilterStatus, setOrderFilterStatus] = useState<'all' | OrderStatus>('all');
  const [dispecherViewMode, setDispecherViewMode] = useState<'split' | 'list'>('split');
  const [selectedMapOrderId, setSelectedMapOrderId] = useState<string | undefined>(undefined);
  const [auditRoleFilter, setAuditRoleFilter] = useState<'all' | 'customer' | 'restaurant' | 'courier' | 'admin'>('all');
  const [forecastPeriod, setForecastPeriod] = useState<'daily' | 'weekly' | 'monthly'>('monthly');

  // Editing Product Modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCreatingProduct, setIsCreatingProduct] = useState(false);
  const [productImagePreview, setProductImagePreview] = useState<string>('');

  // Editing Banner Modal
  const [editingBanner, setEditingBanner] = useState<PromoBanner | null>(null);
  const [bannerImagePreview, setBannerImagePreview] = useState<string>('');

  // Editing Story Modal
  const [editingStory, setEditingStory] = useState<Story | null>(null);
  const [storyImagePreview, setStoryImagePreview] = useState<string>('');

  // Category CMS Modal
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);

  // Staff Account Generator Modal
  const [isCreatingStaff, setIsCreatingStaff] = useState(false);
  const [newStaffRole, setNewStaffRole] = useState<'restaurant' | 'courier'>('restaurant');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffLogin, setNewStaffLogin] = useState('');
  const [newStaffPass, setNewStaffPass] = useState('');
  const [newStaffBranchId, setNewStaffBranchId] = useState(branches[0]?.id || 'b-buv-markaz');
  const [newStaffPhone, setNewStaffPhone] = useState('+998 ');

  // Promo Code Modal
  const [isCreatingPromo, setIsCreatingPromo] = useState(false);
  const [promoType, setPromoType] = useState<'percentage' | 'fixed'>('percentage');
  const [promoValue, setPromoValue] = useState<number>(15);
  const promoPrefix = 'JANGOO';
  const [promoMinOrder, setPromoMinOrder] = useState<number>(40000);
  const [promoCustomCode, setPromoCustomCode] = useState<string>('');

  // Editable Settings Local State
  const [localSettings, setLocalSettings] = useState(appSettings);

  // Customer CMS States
  const [editingCustomer, setEditingCustomer] = useState<CustomerData | null>(null);
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);
  const [customerFormName, setCustomerFormName] = useState('');
  const [customerFormPhone, setCustomerFormPhone] = useState('+998 ');
  const [customerFormUsername, setCustomerFormUsername] = useState('');
  const [customerFormCoins, setCustomerFormCoins] = useState<number>(10000);
  const [customerFormBlocked, setCustomerFormBlocked] = useState<boolean>(false);

  // Branch CMS States
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [isCreatingBranch, setIsCreatingBranch] = useState(false);
  const [branchFormNameUz, setBranchFormNameUz] = useState('');
  const [branchFormNameRu, setBranchFormNameRu] = useState('');
  const [branchFormAddressUz, setBranchFormAddressUz] = useState('');
  const [branchFormAddressRu, setBranchFormAddressRu] = useState('');
  const [branchFormPhone, setBranchFormPhone] = useState('+998 (71) 200-88-00');
  const [branchFormManager, setBranchFormManager] = useState('');
  const [branchFormHours, setBranchFormHours] = useState('09:00 - 02:00');
  const [branchFormStatus, setBranchFormStatus] = useState<any>('active');
  const [branchFormIsOpen, setBranchFormIsOpen] = useState(true);
  const [branchFormRating, setBranchFormRating] = useState<number>(4.9);

  // Staff Edit & Filter States
  const [editingStaff, setEditingStaff] = useState<StaffAccount | null>(null);
  const [staffFilterRole, setStaffFilterRole] = useState<'all' | 'restaurant' | 'courier'>('all');

  // Success save indicator
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const showSaved = (msg: string) => {
    setSavedMessage(msg);
    setTimeout(() => setSavedMessage(null), 2500);
  };

  // Handle Admin Login submission (role is verified by the server)
  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const result = await loginAdmin(adminLoginInput, adminPassInput);
    if (!result.success) {
      setAuthError(result.error || "Login yoki parol noto'g'ri");
    }
  };

  // Generator for Random Staff Credentials
  const handleGenerateStaffCredentials = () => {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    setNewStaffLogin(newStaffRole === 'restaurant' ? `rest_jangoo_${randomSuffix}` : `kuryer_${randomSuffix}`);
    setNewStaffPass(generateStaffPassword());
  };

  // Copy staff credentials to clipboard for Telegram
  const handleCopyStaffCredentials = (acc: StaffAccount) => {
    const text = `Assalomu alaykum, ${acc.name}!\n` +
      `Sizning JanGO tizimiga kirish ma'lumotlaringiz:\n\n` +
      `🌐 Sayt: ${window.location.origin}\n` +
      `🔑 Rol: ${acc.role === 'restaurant' ? 'Restoran / Oshxona' : 'Tezkor Kuryer'}\n` +
      `👤 Login: ${acc.login}\n` +
      `🔒 Parol: ${acc.pass}\n\n` +
      `Ushbu ma'lumotlarni ilovadagi "Xodimlar va Boshqaruv" bo'limida kiriting.`;
    navigator.clipboard.writeText(text);
    showSaved(`"${acc.name}" uchun login & parol nusxalandi!`);
  };

  // Submit new Staff Account
  const handleSaveStaffAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffName.trim() || !newStaffLogin.trim() || !newStaffPass.trim()) {
      alert("Iltimos, barcha maydonlarni to'ldiring!");
      return;
    }

    const branch = branches.find(b => b.id === newStaffBranchId);
    const createdName = newStaffName.trim();

    const created = await addStaffAccount({
      role: newStaffRole,
      login: newStaffLogin.trim().toLowerCase(),
      pass: newStaffPass.trim(),
      name: createdName,
      phone: newStaffPhone,
      branchId: newStaffRole === 'restaurant' ? newStaffBranchId : undefined,
      branchName: newStaffRole === 'restaurant' ? (branch?.nameUz || 'Buvayda markaz filiali') : undefined,
      isActive: true
    });
    if (!created.ok) return; // the error is already shown; keep the form open

    setIsCreatingStaff(false);
    setNewStaffName('');
    showSaved(`"${createdName}" hisobi muvaffaqiyatli yaratildi!`);
  };

  // Universal File reader for images
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'product' | 'banner' | 'story') => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        alert("Rasm hajmi 5MB dan oshmasligi kerak!");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        if (target === 'product') {
          setProductImagePreview(result);
          if (editingProduct) setEditingProduct({ ...editingProduct, image: result });
        } else if (target === 'banner') {
          setBannerImagePreview(result);
          if (editingBanner) setEditingBanner({ ...editingBanner, image: result });
        } else if (target === 'story') {
          setStoryImagePreview(result);
          if (editingStory) setEditingStory({ ...editingStory, thumbnail: result });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Filter products
  const filteredProducts = products.filter(p => 
    p.titleUz.toLowerCase().includes(productSearch.toLowerCase()) ||
    p.titleRu.toLowerCase().includes(productSearch.toLowerCase()) ||
    p.categoryId.toLowerCase().includes(productSearch.toLowerCase())
  );

  // Filter customers
  const filteredCustomers = customers.filter(c => 
    c.name.toLowerCase().includes(customerSearch.toLowerCase()) ||
    c.phone.includes(customerSearch) ||
    c.username.toLowerCase().includes(customerSearch.toLowerCase())
  );

  // Filter staff
  const filteredStaff = staffAccounts.filter(s => {
    const matchesSearch = s.name.toLowerCase().includes(staffSearch.toLowerCase()) ||
      s.login.toLowerCase().includes(staffSearch.toLowerCase()) ||
      s.role.includes(staffSearch.toLowerCase());
    const matchesRole = staffFilterRole === 'all' || s.role === staffFilterRole;
    return matchesSearch && matchesRole;
  });

  // Filter and sort orders with Dispecher Alert System (delayed orders pinned to top!)
  const filteredOrders = useMemo(() => {
    const list = orders.filter(o => {
      const matchesSearch = o.id.toLowerCase().includes(orderSearch.toLowerCase()) ||
        (o.customerName && o.customerName.toLowerCase().includes(orderSearch.toLowerCase())) ||
        o.address.toLowerCase().includes(orderSearch.toLowerCase());
      const matchesStatus = orderFilterStatus === 'all' || o.status === orderFilterStatus;
      return matchesSearch && matchesStatus;
    });

    return list.sort((a, b) => {
      const aDelayed = a.isDelayed || false;
      const bDelayed = b.isDelayed || false;
      if (aDelayed && !bDelayed) return -1;
      if (!aDelayed && bDelayed) return 1;
      return 0;
    });
  }, [orders, orderSearch, orderFilterStatus]);

  const activeOrdersForMap = useMemo(() => {
    return orders.filter(o => o.status !== 'completed' && o.status !== 'cancelled');
  }, [orders]);

  const cookingOrdersCount = useMemo(() => orders.filter(o => o.status === 'cooking').length, [orders]);
  const deliveringOrdersCount = useMemo(() => orders.filter(o => o.status === 'delivering').length, [orders]);
  // A cancelled order comes back only after an explicit confirmation (the server also requires `reopen: true`)
  const changeOrderStatus = (order: { id: string; status: string }, status: OrderStatus) => {
    if (order.status === 'cancelled') {
      if (!window.confirm(`Buyurtma #${order.id} bekor qilingan. Qayta faollashtirasizmi?\nPromokod va J-Coin qayta hisoblanadi; imkoni bo'lmasa, buyurtma o'zgarmaydi.`)) return;
      void adminUpdateOrder(order.id, { status, reopen: true });
      return;
    }
    void adminUpdateOrder(order.id, { status });
  };

  const delayedOrdersCount = useMemo(() => orders.filter(o => (o.isDelayed || false) && o.status !== 'completed' && o.status !== 'cancelled').length, [orders]);
  const courierStaff = useMemo(() => staffAccounts.filter(s => s.role === 'courier' && s.status === 'active'), [staffAccounts]);

  // Filter audit logs
  const filteredLogs = auditLogs.filter(l => {
    if (auditRoleFilter === 'all') return true;
    return l.role === auditRoleFilter;
  });

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;

    const result = isCreatingProduct ? await addProduct(editingProduct) : await updateProduct(editingProduct);
    if (!result.ok) return;
    showSaved(isCreatingProduct ? "Yangi taom muvaffaqiyatli qo'shildi!" : "Taom ma'lumotlari va rasmi yangilandi!");
    setEditingProduct(null);
    setIsCreatingProduct(false);
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBanner) return;
    const result = await updateBanner(editingBanner);
    if (!result.ok) return;
    setEditingBanner(null);
    showSaved("Bosh sahifa banneri va rasmi yangilandi!");
  };

  const handleSaveStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStory) return;
    const result = await updateStory(editingStory);
    if (!result.ok) return;
    setEditingStory(null);
    showSaved("Story hikoyasi va rasmlari yangilandi!");
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    const result = isCreatingCategory ? await addCategory(editingCategory) : await updateCategory(editingCategory);
    if (!result.ok) return;
    showSaved(isCreatingCategory ? "Yangi kategoriya qo'shildi!" : "Kategoriya yangilandi!");
    setEditingCategory(null);
  };

  // Customer Handlers
  const openCreateCustomer = () => {
    setCustomerFormName('');
    setCustomerFormPhone('+998 ');
    setCustomerFormUsername('');
    setCustomerFormCoins(10000);
    setCustomerFormBlocked(false);
    setIsCreatingCustomer(true);
    setEditingCustomer(null);
  };

  const openEditCustomer = (cust: CustomerData) => {
    setEditingCustomer(cust);
    setCustomerFormName(cust.name);
    setCustomerFormPhone(cust.phone);
    setCustomerFormUsername(cust.username || '');
    setCustomerFormCoins(cust.coins || 0);
    setCustomerFormBlocked(Boolean(cust.isBlocked));
    setIsCreatingCustomer(false);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerFormName.trim() || !customerFormPhone.trim()) {
      alert("Iltimos, ism va telefon raqamini to'liq kiriting!");
      return;
    }
    if (isCreatingCustomer) {
      const created = await addCustomer({
        name: customerFormName.trim(),
        phone: customerFormPhone.trim(),
        username: customerFormUsername.replace(/^@/, '').trim() || 'customer',
        coins: Number(customerFormCoins) || 0,
        totalSpent: 0,
        ordersCount: 0,
        isBlocked: customerFormBlocked,
      });
      if (!created.ok) return;
      showSaved("Yangi mijoz muvaffaqiyatli bazaga qo'shildi!");
      setIsCreatingCustomer(false);
    } else if (editingCustomer) {
      const updated = await updateCustomer({
        ...editingCustomer,
        name: customerFormName.trim(),
        phone: customerFormPhone.trim(),
        username: customerFormUsername.replace(/^@/, '').trim() || 'customer',
        coins: Number(customerFormCoins) || 0,
        isBlocked: customerFormBlocked,
      });
      if (!updated.ok) return;
      showSaved("Mijoz ma'lumotlari yangilandi!");
      setEditingCustomer(null);
    }
  };

  // Branch Handlers
  const openCreateBranch = () => {
    setBranchFormNameUz('');
    setBranchFormNameRu('');
    setBranchFormAddressUz('');
    setBranchFormAddressRu('');
    setBranchFormPhone('+998 (71) 200-88-00');
    setBranchFormManager('');
    setBranchFormHours('09:00 - 02:00');
    setBranchFormStatus('active');
    setBranchFormIsOpen(true);
    setBranchFormRating(4.9);
    setIsCreatingBranch(true);
    setEditingBranch(null);
  };

  const openEditBranch = (br: Branch) => {
    setEditingBranch(br);
    setBranchFormNameUz(br.nameUz);
    setBranchFormNameRu(br.nameRu || br.nameUz);
    setBranchFormAddressUz(br.addressUz);
    setBranchFormAddressRu(br.addressRu || br.addressUz);
    setBranchFormPhone(br.phone || '+998 (71) 200-88-00');
    setBranchFormManager(br.managerName || '');
    setBranchFormHours(br.workHours || '09:00 - 02:00');
    setBranchFormStatus(br.status || 'active');
    setBranchFormIsOpen(br.isOpen !== false);
    setBranchFormRating(br.rating || 4.9);
    setIsCreatingBranch(false);
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchFormNameUz.trim() || !branchFormAddressUz.trim()) {
      alert("Iltimos, filial nomi va manzilini kiriting!");
      return;
    }
    if (isCreatingBranch) {
      const created = await addBranch({
        nameUz: branchFormNameUz.trim(),
        nameRu: branchFormNameRu.trim() || branchFormNameUz.trim(),
        addressUz: branchFormAddressUz.trim(),
        addressRu: branchFormAddressRu.trim() || branchFormAddressUz.trim(),
        phone: branchFormPhone.trim(),
        managerName: branchFormManager.trim() || 'Filial Boshqaruvchisi',
        workHours: branchFormHours.trim(),
        status: branchFormStatus,
        isOpen: branchFormIsOpen,
        rating: Number(branchFormRating) || 4.9,
      });
      if (!created.ok) return;
      showSaved("Yangi filial muvaffaqiyatli bazaga qo'shildi!");
      setIsCreatingBranch(false);
    } else if (editingBranch) {
      const updated = await updateBranch({
        ...editingBranch,
        nameUz: branchFormNameUz.trim(),
        nameRu: branchFormNameRu.trim() || branchFormNameUz.trim(),
        addressUz: branchFormAddressUz.trim(),
        addressRu: branchFormAddressRu.trim() || branchFormAddressUz.trim(),
        phone: branchFormPhone.trim(),
        managerName: branchFormManager.trim() || 'Filial Boshqaruvchisi',
        workHours: branchFormHours.trim(),
        status: branchFormStatus,
        isOpen: branchFormIsOpen,
        rating: Number(branchFormRating) || 4.9,
      });
      if (!updated.ok) return;
      showSaved("Filial ma'lumotlari muvaffaqiyatli yangilandi!");
      setEditingBranch(null);
    }
  };

  // Staff Edit Handler
  const openEditStaff = (acc: StaffAccount) => {
    setEditingStaff({ ...acc });
  };

  const handleSaveStaffEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    const result = await updateStaffAccount(editingStaff);
    if (!result.ok) return;
    showSaved(`"${editingStaff.name}" ma'lumotlari muvaffaqiyatli yangilandi!`);
    setEditingStaff(null);
  };

  // Save Settings
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await updateAppSettings(localSettings);
    if (!result.ok) return;
    showSaved("Barcha tizim va biznes qoidalari sozlamalari saqlandi!");
  };

  // Create Promo Code
  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalCode = promoCustomCode.trim() 
      ? promoCustomCode.trim().toUpperCase() 
      : `${promoPrefix.trim().toUpperCase()}${promoType === 'percentage' ? promoValue : ''}_${Math.floor(100 + Math.random() * 900)}`;
    
    const created = await addPromoCode({
      id: `pr-${Date.now()}`,
      code: finalCode,
      discountType: promoType,
      discountValue: promoValue,
      minOrderAmount: promoMinOrder,
      maxUses: 500,
      usedCount: 0,
      isActive: true,
      descriptionUz: `${promoType === 'percentage' ? `${promoValue}% chegirma` : `${promoValue.toLocaleString('ru-RU')} so'm chegirma vaucheri`}`,
      createdAt: new Date().toISOString().split('T')[0]
    });
    if (!created.ok) return;

    setIsCreatingPromo(false);
    setPromoCustomCode('');
    showSaved(`"${finalCode}" promokodi yaratildi va ishga tushirildi!`);
  };

  // IF ADMIN IS NOT LOGGED IN, SHOW MODERN AUTH SCREEN
  if (!isAdminLoggedIn) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 font-sans text-gray-900 dark:text-slate-100 transition-colors duration-200">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white flex items-center justify-center mx-auto shadow-lg shadow-purple-600/20">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-black tracking-tight text-gray-900 dark:text-white">JanGO Super Admin</h2>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              Admin boshqaruv tizimiga kirish uchun ma'lumotlarni kiriting
            </p>
          </div>

          <form onSubmit={handleAdminAuth} className="mt-6 space-y-4">
            {authError && (
              <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-start space-x-2 text-red-600 dark:text-red-400 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Admin Logini
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400 dark:text-slate-500">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={adminLoginInput}
                  onChange={(e) => setAdminLoginInput(e.target.value)}
                  placeholder="Admin login"
                  required
                  className="w-full pl-10 pr-3 py-2.5 rounded-2xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-semibold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 focus:outline-hidden focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Admin Paroli
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400 dark:text-slate-500">
                  <KeyRound className="w-4 h-4" />
                </div>
                <input
                  type={showAdminPass ? 'text' : 'password'}
                  value={adminPassInput}
                  onChange={(e) => setAdminPassInput(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-semibold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 focus:outline-hidden focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPass(!showAdminPass)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 dark:text-slate-400 hover:text-gray-700 dark:hover:text-white"
                >
                  {showAdminPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 active:scale-98 rounded-2xl font-black text-sm text-white shadow-lg shadow-purple-600/25 transition-all"
              >
                Admin Paneliga Kirish
              </button>
            </div>

            <button
              type="button"
              onClick={logoutToCustomer}
              className="w-full py-2 text-xs font-bold text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-white transition-colors"
            >
              ← Mijoz portaliga qaytish
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-28 min-h-screen bg-slate-50 dark:bg-slate-950 text-gray-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      
      {/* 1. TOP ADMIN SUPER BAR */}
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-4 sticky top-0 z-30 border-b border-gray-100 dark:border-slate-800 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white flex items-center justify-center font-black shadow-md shadow-purple-600/20">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="font-black text-sm text-gray-900 dark:text-white">JanGO Super Admin</h2>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                  Omni-Controller
                </span>
              </div>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">Mijoz, Restoran & Kuryer to'liq boshqaruvi</p>
            </div>
          </div>

          <div className="flex items-center space-x-1.5">
            {/* Direct Baza / Ekran Switcher to Courier & Restaurant */}
            <button
              type="button"
              onClick={() => setCurrentRole('courier')}
              className="px-2.5 sm:px-3 py-2 rounded-2xl bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-black flex items-center space-x-1 transition-all active:scale-95 shadow-2xs"
              title="Kuryer ekraniga o'tish (Kuryer bazasi)"
            >
              <Bike className="w-4 h-4" />
              <span>Kuryer</span>
            </button>

            <button
              type="button"
              onClick={() => setCurrentRole('restaurant')}
              className="px-2.5 sm:px-3 py-2 rounded-2xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-black flex items-center space-x-1 transition-all active:scale-95 shadow-2xs"
              title="Restoran oshxonasiga o'tish (KDS bazasi)"
            >
              <ChefHat className="w-4 h-4" />
              <span>Restoran</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('devops_console')}
              className={`px-2.5 sm:px-3 py-2 rounded-2xl text-xs font-black flex items-center space-x-1 transition-all active:scale-95 shadow-2xs border ${
                activeTab === 'devops_console'
                  ? 'bg-purple-600 text-white border-purple-500'
                  : 'bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
              }`}
              title="DevOps va D1 SQL Runner"
            >
              <Terminal className="w-4 h-4" />
              <span>DevOps</span>
            </button>

            <button
              type="button"
              onClick={() => setCurrentRole('customer')}
              className="px-2.5 sm:px-3 py-2 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-black flex items-center space-x-1 transition-all active:scale-95 shadow-2xs"
              title="Mijoz ekraniga o'tish"
            >
              <User className="w-4 h-4" />
              <span>Mijoz</span>
            </button>

            {/* Burchakdagi Bo'limlar Menyusi Tugmasi (Corner Menu Button) */}
            <button
              type="button"
              onClick={() => setIsCornerMenuOpen(true)}
              className="px-3 py-2 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-black flex items-center space-x-1.5 shadow-md shadow-purple-600/25 active:scale-95 transition-all"
              title="Burchakdagi Bo'limlar Menyusi"
            >
              <Menu className="w-4 h-4" />
              <span>Bo'limlar</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2.5 rounded-2xl border text-xs font-bold transition-all bg-gray-50 dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-700 dark:text-amber-400 hover:bg-gray-100 dark:hover:bg-slate-700 shadow-2xs"
              title={theme === 'dark' ? "Kun rejimi" : "Tun rejimi"}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-gray-700" />}
            </button>

            <button
              onClick={logoutToCustomer}
              className="px-3.5 py-2 rounded-2xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 text-xs font-bold flex items-center space-x-1.5 transition-colors shadow-2xs"
              title="Admin tizimidan chiqish"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Chiqish</span>
            </button>
          </div>
        </div>

        {/* Global Key Metrics Overview */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
          <div className="p-3 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs">
            <span className="text-[10px] text-gray-400 dark:text-slate-400 uppercase font-bold tracking-wider block">Jami Tushum (GMV)</span>
            <span className="text-xs sm:text-sm font-black text-emerald-700 dark:text-emerald-400 mt-0.5 block truncate">
              {adminStats.totalRevenue.toLocaleString('ru-RU')} so'm
            </span>
          </div>

          <div className="p-3 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs">
            <span className="text-[10px] text-gray-400 dark:text-slate-400 uppercase font-bold tracking-wider block">Buyurtmalar</span>
            <span className="text-xs sm:text-sm font-black text-gray-900 dark:text-white mt-0.5 block">
              {adminStats.totalOrdersCount} ta
            </span>
          </div>

          <div className="p-3 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs">
            <span className="text-[10px] text-gray-400 dark:text-slate-400 uppercase font-bold tracking-wider block">Filiallar & Kuryerlar</span>
            <span className="text-xs sm:text-sm font-black text-amber-600 dark:text-amber-400 mt-0.5 block">
              {adminStats.activeBranchesCount} filial / {staffAccounts.length} xodim
            </span>
          </div>

          <div className="p-3 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs">
            <span className="text-[10px] text-gray-400 dark:text-slate-400 uppercase font-bold tracking-wider block">Faol Promokodlar</span>
            <span className="text-xs sm:text-sm font-black text-purple-700 dark:text-purple-300 mt-0.5 block">
              {promoCodes.filter(p => p.isActive).length} ta faol aksiya
            </span>
          </div>
        </div>
      </div>

      {/* Floating Save Notification */}
      {savedMessage && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-emerald-600 text-white rounded-2xl shadow-xl text-xs font-bold flex items-center space-x-2 animate-bounce">
          <Check className="w-4 h-4" />
          <span>{savedMessage}</span>
        </div>
      )}

      {/* 2. ACTIVE SECTION INDICATOR & QUICK DRAWER TRIGGER (Gorizontal chalg'ituvchi tablar o'rniga qulay menyu) */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-gray-100 dark:border-slate-800 sticky top-0 sm:top-[73px] z-20">
        <div className="flex items-center space-x-2">
          <span className="text-[11px] text-gray-400 dark:text-slate-500 font-bold uppercase tracking-wider">Hozirgi bo'lim:</span>
          <span className="px-3 py-1 rounded-xl text-xs font-black bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 flex items-center space-x-1.5 shadow-2xs">
            <span>
              {activeTab === 'omni_view' && `📱 Jonli Ekranlar (Omni-View)`}
              {activeTab === 'orders_cms' && `📋 Buyurtmalar (${orders.length})`}
              {activeTab === 'customers' && `👥 Mijozlar Bazasi (${customers.length})`}
              {activeTab === 'branches' && `🏢 Filiallar (${branches.length})`}
              {activeTab === 'staff_cms' && `🔑 Xodimlar (${staffAccounts.length})`}
              {activeTab === 'menu_cms' && `🍔 Taomlar & Rasmlar (${products.length})`}
              {activeTab === 'categories_cms' && `🏷️ Kategoriyalar (${categories.length})`}
              {activeTab === 'banners_cms' && `🎨 Bosh Bannerlar (${banners.length})`}
              {activeTab === 'stories_cms' && `📱 Stories (${stories.length})`}
              {activeTab === 'promos_cms' && `🏷️ Promokodlar (${promoCodes.length})`}
              {activeTab === 'profit_forecast' && `📈 Foydalar Prognozi`}
              {activeTab === 'settings_cms' && `⚙️ Tizim & Biznes Sozlamalari`}
              {activeTab === 'devops_console' && `🛠️ DevOps & D1 SQL Console`}
              {activeTab === 'audit_logs' && `📜 Harakatlar Tarixi (${auditLogs.length})`}
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setIsCornerMenuOpen(true)}
          className="px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-xs font-extrabold flex items-center space-x-1.5 transition-all active:scale-95"
        >
          <Menu className="w-3.5 h-3.5" />
          <span>Bo'limlar</span>
        </button>
      </div>

      {/* 3. ADMIN CONTENT AREA */}
      <div className="p-4 space-y-4 flex-1">

        {/* ============================================================== */}
        {/* TAB 1: OMNI-VIEW (JONLI EKRANLAR VA TO'G'RIDAN-TO'G'RI O'ZGARTIRISH) */}
        {/* ============================================================== */}
        {activeTab === 'omni_view' && (
          <div className="space-y-4">
            <div className="p-4 bg-gradient-to-r from-purple-600/10 to-indigo-600/10 border border-purple-200 dark:border-purple-800/60 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white flex items-center space-x-2">
                  <Smartphone className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                  <span>Jonli Ekranlar & Interaktiv Boshqaruv (Omni-View)</span>
                </h3>
                <p className="text-xs text-gray-600 dark:text-slate-400 mt-1">
                  Mijoz, Restoran va Kuryer ekranlarida ko'rinib turgan har qanday narsani to'g'ridan-to'g'ri o'zgartiring
                </p>
              </div>

              {/* Omni Role Switcher Chips */}
              <div className="flex p-1 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shrink-0">
                <button
                  onClick={() => setOmniRole('customer')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
                    omniRole === 'customer'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-gray-600 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Mijoz Ekrani</span>
                </button>

                <button
                  onClick={() => setOmniRole('restaurant')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
                    omniRole === 'restaurant'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-gray-600 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  <ChefHat className="w-3.5 h-3.5" />
                  <span>Restoran KDS</span>
                </button>

                <button
                  onClick={() => setOmniRole('courier')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
                    omniRole === 'courier'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-gray-600 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  <Bike className="w-3.5 h-3.5" />
                  <span>Kuryer Ekrani</span>
                </button>
              </div>
            </div>

            {/* A. CUSTOMER SCREEN INSPECTOR */}
            {omniRole === 'customer' && (
              <div className="space-y-4">
                <div className="p-4 bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800">
                    <div>
                      <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">📱 Mijoz Bosh Ekrani & Taomlar Vitrinasi</h4>
                      <p className="text-xs text-gray-500 dark:text-slate-400">Har bir elementni bosib narx, rasm yoki mavjudlikni darhol o'zgartiring</p>
                    </div>
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-xl">
                      Yetkazish: {appSettings.defaultDeliveryFee.toLocaleString('ru-RU')} so'm ({appSettings.freeDeliveryThreshold.toLocaleString('ru-RU')} so'mdan bepul)
                    </span>
                  </div>

                  {/* Quick Product Grid in Simulator */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {products.slice(0, 6).map(prod => (
                      <div 
                        key={prod.id} 
                        className="p-3 bg-gray-50 dark:bg-slate-800/80 rounded-2xl border border-gray-200 dark:border-slate-700 flex items-center justify-between group hover:border-purple-400 transition-all"
                      >
                        <div className="flex items-center space-x-2.5 truncate">
                          <img src={prod.image} alt="" className="w-12 h-12 rounded-xl object-cover shrink-0" />
                          <div className="truncate">
                            <p className="text-xs font-extrabold text-gray-900 dark:text-white truncate">{prod.titleUz}</p>
                            <p className="text-xs font-black text-amber-600 dark:text-amber-400">{prod.price.toLocaleString('ru-RU')} so'm</p>
                          </div>
                        </div>

                        <div className="flex items-center space-x-1 shrink-0 ml-2">
                          <button
                            onClick={() => toggleProductStock(prod.id)}
                            className={`px-2 py-1 rounded-lg text-[10px] font-black ${
                              prod.inStock 
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300' 
                                : 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300'
                            }`}
                          >
                            {prod.inStock ? 'Bor' : 'Stop'}
                          </button>
                          <button
                            onClick={() => {
                              setEditingProduct({ ...prod });
                              setProductImagePreview(prod.image);
                              setIsCreatingProduct(false);
                            }}
                            className="p-1 rounded-lg bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 hover:bg-purple-600 hover:text-white transition-colors"
                            title="Tahrirlash"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* B. RESTAURANT KDS INSPECTOR */}
            {omniRole === 'restaurant' && (
              <div className="space-y-4">
                <div className="p-4 bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800">
                    <div>
                      <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">🍳 Oshpaz & Restoran KDS Nazorati</h4>
                      <p className="text-xs text-gray-500 dark:text-slate-400">Restoranning barcha buyurtmalarini boshqaring, statusini o'zgartiring</p>
                    </div>

                    <div className="flex items-center space-x-2 text-xs">
                      <span className="text-gray-500 dark:text-slate-400 font-bold">Filial:</span>
                      <select
                        value={activeBranchId}
                        onChange={(e) => setActiveBranchId(e.target.value)}
                        className="bg-gray-100 dark:bg-slate-800 text-xs font-bold rounded-xl px-2 py-1 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700"
                      >
                        {branches.map(b => (
                          <option key={b.id} value={b.id}>{b.nameUz}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {orders.slice(0, 4).map(order => (
                      <div key={order.id} className="p-3.5 rounded-2xl bg-gray-50 dark:bg-slate-800/80 border border-gray-200 dark:border-slate-700 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-black text-gray-900 dark:text-white">#{order.id}</span>
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                            {order.status}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 dark:text-slate-300 font-medium">
                          {(order.items || []).map((i: any) => `${i.quantity || 1}x ${i.product?.titleUz || i.title || 'Taom'}`).join(', ')}
                        </p>
                        <div className="flex space-x-2 pt-1">
                          <button
                            onClick={() => updateOrderStatus(order.id, 'cooking')}
                            className="flex-1 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-[11px] font-bold"
                          >
                            🍳 Pishirish
                          </button>
                          <button
                            onClick={() => updateOrderStatus(order.id, 'ready')}
                            className="flex-1 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-[11px] font-bold"
                          >
                            📦 Tayyor (Kuryerga)
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* C. COURIER SCREEN INSPECTOR */}
            {omniRole === 'courier' && (
              <div className="space-y-4">
                <div className="p-4 bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800">
                    <div>
                      <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">🛵 Kuryer Ekrani & Yetkazish Radari</h4>
                      <p className="text-xs text-gray-500 dark:text-slate-400">Har bir kuryer harakatini kuzatish va buyurtmani kuchaytirilgan holda yetkazish</p>
                    </div>
                    <span className="text-xs font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 px-2.5 py-1 rounded-xl">
                      Kuryer haqi: {appSettings.courierPayoutPerOrder.toLocaleString('ru-RU')} so'm / buyurtma
                    </span>
                  </div>

                  <div className="space-y-2">
                    {orders.filter(o => o.status === 'delivering' || o.status === 'cooking' || o.status === 'ready').map(order => (
                      <div key={order.id} className="p-3 bg-gray-50 dark:bg-slate-800/80 rounded-2xl border border-blue-200 dark:border-blue-900/60 flex items-center justify-between">
                        <div>
                          <div className="flex items-center space-x-2">
                            <span className="font-black text-sm text-gray-900 dark:text-white">#{order.id}</span>
                            <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300">🛵 {order.status}</span>
                          </div>
                          <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">Manzil: {order.address}</p>
                        </div>

                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => updateOrderStatus(order.id, 'completed')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs"
                          >
                            ✅ Yetkazildi
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 2: BUYURTMALAR DISPECHER BENTO GRID & SPLIT-SCREEN MAP */}
        {/* ============================================================== */}
        {activeTab === 'orders_cms' && (
          <div className="space-y-4">
            
            {/* 1. BENTO GRID KPI METRICS */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 shadow-2xs">
                <div className="flex items-center justify-between text-gray-500 dark:text-slate-400 text-xs font-bold">
                  <span>Jami Buyurtmalar</span>
                  <Activity className="w-4 h-4 text-purple-600" />
                </div>
                <p className="text-2xl font-black text-gray-900 dark:text-white mt-1">{orders.length}</p>
                <span className="text-[10px] text-gray-400">Barcha vaqtdagi oqim</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/50 shadow-2xs">
                <div className="flex items-center justify-between text-blue-600 dark:text-blue-400 text-xs font-bold">
                  <span>Oshxonada</span>
                  <ChefHat className="w-4 h-4" />
                </div>
                <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">{cookingOrdersCount}</p>
                <span className="text-[10px] text-gray-400">Pishirilayotgan taomlar</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/50 shadow-2xs">
                <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400 text-xs font-bold">
                  <span>Kuryer Yo'lda</span>
                  <Bike className="w-4 h-4" />
                </div>
                <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">{deliveringOrdersCount}</p>
                <span className="text-[10px] text-gray-400">Mijozga eltmoqda</span>
              </div>

              <div className={`p-3.5 rounded-2xl border shadow-2xs transition-all ${
                delayedOrdersCount > 0
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-400 dark:border-red-800 ring-2 ring-red-500/30'
                  : 'bg-white dark:bg-slate-900 border-gray-100 dark:border-slate-800'
              }`}>
                <div className="flex items-center justify-between text-red-600 dark:text-red-400 text-xs font-bold">
                  <span className="flex items-center space-x-1">
                    {delayedOrdersCount > 0 && <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />}
                    <span>Kechikish Xavfi</span>
                  </span>
                  <AlertCircle className="w-4 h-4" />
                </div>
                <p className="text-2xl font-black text-red-600 dark:text-red-400 mt-1">{delayedOrdersCount}</p>
                <span className="text-[10px] font-semibold text-gray-400">
                  {delayedOrdersCount > 0 ? "🚨 5+ daqiqa kechikkan!" : "✓ Barcha buyurtma vaqtida"}
                </span>
              </div>
            </div>

            {/* 2. DISPECHER CONTROLS (Split-Screen Switcher & Search) */}
            <div className="p-3 bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xs space-y-2.5">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
                
                {/* View Mode Toggle */}
                <div className="flex items-center space-x-1.5 p-1 bg-gray-100 dark:bg-slate-800 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setDispecherViewMode('split')}
                    className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center justify-center space-x-1.5 transition-all ${
                      dispecherViewMode === 'split'
                        ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md'
                        : 'text-gray-600 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    <Map className="w-3.5 h-3.5" />
                    <span>⚡ Split-Screen (Oqim + Xarita)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDispecherViewMode('list')}
                    className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center justify-center space-x-1.5 transition-all ${
                      dispecherViewMode === 'list'
                        ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md'
                        : 'text-gray-600 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    <ListFilter className="w-3.5 h-3.5" />
                    <span>📋 Ro'yxat Ko'rinishi</span>
                  </button>
                </div>

                {/* Status Filter */}
                <div className="flex items-center space-x-2">
                  <select
                    value={orderFilterStatus}
                    onChange={(e) => setOrderFilterStatus(e.target.value as any)}
                    className="bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white"
                  >
                    <option value="all">Barcha statuslar ({orders.length})</option>
                    <option value="received">Yangi (Kutilmoqda)</option>
                    <option value="cooking">Oshxonada pishirilmoqda</option>
                    <option value="ready">Kuryerga tayyor</option>
                    <option value="delivering">Yetkazilmoqda (Kuryerda)</option>
                    <option value="completed">Yetkazilgan (Muvaffaqiyatli)</option>
                    <option value="cancelled">Bekor qilingan</option>
                  </select>

                  {/* Smart Auto-Dispatch Button */}
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await fetch('/api/orders/auto-dispatch', { method: 'POST' });
                        const data = await res.json() as any;
                        if (data.dispatchedCount > 0) {
                          alert(`⚡ Aqlli Taqsimlash muvaffaqiyatli! ${data.dispatchedCount} ta buyurtmaga eng yaqin kuryerlar biriktirildi.`);
                          window.location.reload();
                        } else {
                          alert("Barcha tayyor buyurtmalar kuryerlarga biriktirilgan yoki yangi tayyor buyurtma yo'q.");
                        }
                      } catch (e) {
                        alert("Taqsimlashda xatolik yuz berdi");
                      }
                    }}
                    className="px-3 py-2 rounded-2xl text-xs font-black bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white shadow-md active:scale-95 transition-all flex items-center space-x-1.5 shrink-0"
                    title="Tayyor buyurtmalarni Buvaydagi eng yaqin bo'sh kuryerga avtomatik biriktirish"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">⚡ Aqlli Avto-Taqsimlash</span>
                    <span className="sm:hidden">⚡ Avto</span>
                  </button>
                </div>
              </div>

              {/* Search bar */}
              <div className="relative">
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Buyurtma ID, mijoz ismi, telefon yoki Buvayda manzili bo'yicha qidirish..."
                  className="w-full px-4 py-2.5 pl-10 rounded-2xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs font-semibold text-gray-900 dark:text-white focus:outline-hidden"
                />
                <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {/* 3. DISPECHER CONTENT AREA (SPLIT-SCREEN OR FULL LIST) */}
            <div className={`grid gap-4 items-start ${
              dispecherViewMode === 'split' ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'
            }`}>
              
              {/* Orders Stream Column */}
              <div className={`space-y-3 ${
                dispecherViewMode === 'split' ? 'lg:col-span-6 xl:col-span-7 max-h-[720px] overflow-y-auto pr-1' : 'w-full'
              }`}>
                {filteredOrders.length === 0 ? (
                  <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 text-gray-400 text-xs font-bold">
                    Hech qanday buyurtma topilmadi
                  </div>
                ) : (
                  filteredOrders.map(order => {
                    const isDelayed = order.isDelayed || false;
                    const isSelectedOnMap = order.id === selectedMapOrderId;

                    return (
                      <div 
                        key={order.id} 
                        onClick={() => setSelectedMapOrderId(order.id)}
                        className={`p-4 bg-white dark:bg-slate-900 rounded-3xl border transition-all space-y-3 cursor-pointer ${
                          isDelayed
                            ? 'border-red-500 ring-2 ring-red-500/30 bg-red-50/15 dark:bg-red-950/20 shadow-md shadow-red-500/10'
                            : isSelectedOnMap
                            ? 'border-[#7AC943] ring-2 ring-[#7AC943]/30 shadow-md'
                            : 'border-gray-100 dark:border-slate-800 shadow-2xs hover:shadow-md'
                        }`}
                      >
                        {/* DELAY ALERT BANNER (Alert System) */}
                        {isDelayed && (
                          <div className="p-2 rounded-xl bg-red-500/15 border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-black flex items-center justify-between animate-pulse">
                            <span className="flex items-center space-x-1.5">
                              <span>🚨</span>
                              <span>DIQQAT: 5+ DAQIQA KECHIKMOQDA! Tezkor chora ko'ring</span>
                            </span>
                            <span className="text-[10px] uppercase font-black bg-red-600 text-white px-2 py-0.5 rounded-md">
                              Kechikkan
                            </span>
                          </div>
                        )}

                        <div className="flex items-start justify-between pb-2 border-b border-gray-100 dark:border-slate-800">
                          <div className="flex items-center space-x-2.5">
                            <span className="font-black text-base text-gray-900 dark:text-white">#{order.id}</span>
                            <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                              order.status === 'received' ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300' :
                              order.status === 'cooking' ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300' :
                              order.status === 'ready' ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300' :
                              order.status === 'delivering' ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300' :
                              order.status === 'completed' ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300' :
                              'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300'
                            }`}>
                              {order.status === 'ready' ? 'kuryerga tayyor' : order.status}
                            </span>
                          </div>

                          <div className="flex items-center space-x-2 text-xs">
                            <span className="text-gray-500 dark:text-slate-400">{order.date}</span>
                            <span className="font-black text-emerald-700 dark:text-emerald-400">
                              {order.total.toLocaleString('ru-RU')} so'm
                            </span>
                          </div>
                        </div>

                        {order.status === 'cancelled' && (
                          <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-800 dark:text-red-300">
                            <span className="font-black">Bekor qilingan ({order.cancelledBy || 'admin'}):</span> "{order.cancelReason || 'Sabab ko\'rsatilmagan'}"
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          <div>
                            <p className="text-gray-500 dark:text-slate-400">Mijoz: <span className="font-bold text-gray-900 dark:text-white">{order.customerName || 'Mijoz'} ({order.phone})</span></p>
                            <p className="text-gray-500 dark:text-slate-400 mt-0.5">Manzil: <span className="font-bold text-gray-900 dark:text-white">{order.address}</span></p>
                          </div>
                          <div>
                            <p className="text-gray-500 dark:text-slate-400">To'lov usuli: <span className="font-bold text-emerald-700 dark:text-emerald-400 uppercase">{order.paymentMethod}</span></p>
                            <p className="text-gray-500 dark:text-slate-400 mt-0.5">Taomlar: <span className="font-semibold text-gray-800 dark:text-slate-200">{(order.items || []).map((i: any) => `${i.quantity || 1}x ${i.product?.titleUz || i.title || 'Taom'}`).join(', ')}</span></p>
                          </div>
                        </div>

                        {/* Quick Courier Assignment Select (pickup orders never go to a courier) */}
                        {order.deliveryType !== 'pickup' && (
                        <div className="flex items-center space-x-2 pt-2 border-t border-gray-100 dark:border-slate-800">
                          <span className="text-[11px] font-bold text-gray-500 dark:text-slate-400 shrink-0">Kuryer:</span>
                          <select
                            value={order.courierName || ''}
                            onChange={(e) => {
                              const courierName = e.target.value;
                              adminUpdateOrder(order.id, { 
                                courierName,
                                status: order.status === 'ready' || order.status === 'cooking' ? 'delivering' : order.status
                              });
                            }}
                            className="flex-1 py-1.5 px-3 text-xs font-bold rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-900 dark:text-white"
                          >
                            <option value="">{order.courierName ? `Biriktirilgan: ${order.courierName}` : "🛵 Kuryer biriktirish..."}</option>
                            {courierStaff.map(c => (
                              <option key={c.id} value={c.name}>{c.name} (#{c.login})</option>
                            ))}
                          </select>
                        </div>
                        )}

                        {/* Admin Order Action Toolbar */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-gray-100 dark:border-slate-800">
                          <span className="text-[11px] text-gray-400 dark:text-slate-500 font-bold mr-1">Status:</span>
                          <button
                            onClick={() => changeOrderStatus(order, 'received')}
                            className="px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 text-[11px] font-bold active:scale-95"
                          >
                            🔔 Yangi
                          </button>
                          <button
                            onClick={() => changeOrderStatus(order, 'cooking')}
                            className="px-2.5 py-1 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border border-blue-200 text-[11px] font-bold active:scale-95"
                          >
                            🍳 Pishirish
                          </button>
                          <button
                            onClick={() => changeOrderStatus(order, 'ready')}
                            className="px-2.5 py-1 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300 border border-purple-200 text-[11px] font-bold active:scale-95"
                          >
                            📦 Tayyor
                          </button>
                          {order.deliveryType !== 'pickup' && (
                          <button
                            onClick={() => changeOrderStatus(order, 'delivering')}
                            className="px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-300 border border-indigo-200 text-[11px] font-bold active:scale-95"
                          >
                            🛵 Kuryerda
                          </button>
                          )}
                          <button
                            onClick={() => changeOrderStatus(order, 'completed')}
                            className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 text-[11px] font-bold active:scale-95"
                          >
                            ✅ Yakunlash
                          </button>
                          <button
                            onClick={() => cancelOrder(order.id, "Admin tomonidan bekor qilindi", "admin")}
                            className="px-2.5 py-1 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border border-red-200 text-[11px] font-bold active:scale-95"
                          >
                            🚫 Bekor qilish
                          </button>
                          <button
                            onClick={() => {
                              if (confirm(`Buyurtma #${order.id} ni butunlay o'chirmoqchimisiz?`)) {
                                deleteOrder(order.id);
                              }
                            }}
                            className="px-2.5 py-1 rounded-xl bg-gray-100 hover:bg-red-600 hover:text-white dark:bg-slate-800 text-gray-500 dark:text-slate-400 text-[11px] font-bold active:scale-95 ml-auto flex items-center space-x-1 transition-colors"
                            title="Buyurtmani butunlay o'chirish"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>O'chirish</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Right Side: Interactive Leaflet Live Map in Split-Screen mode */}
              {dispecherViewMode === 'split' && (
                <div className="lg:col-span-6 xl:col-span-5 sticky top-20">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-gray-700 dark:text-slate-300 px-1">
                      <span>🗺️ Jonli Buvayda Xaritasi (Filiallar & Kuryerlar)</span>
                      <span className="text-purple-600 dark:text-purple-400 text-[11px]">{activeOrdersForMap.length} ta faol</span>
                    </div>
                    <DispecherMap
                      branches={branches}
                      activeOrders={activeOrdersForMap}
                      selectedOrderId={selectedMapOrderId}
                      onSelectOrder={(id) => {
                        setSelectedMapOrderId(id);
                        setOrderSearch(id);
                      }}
                    />
                  </div>
                </div>
              )}

            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 3: PROMOKODLAR GENERATORI & SKILLARI */}
        {/* ============================================================== */}
        {activeTab === 'promos_cms' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white">Smart Promokodlar Generatori</h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Telegram kanal va marketing aksiyalari uchun yangi promokodlarni yarating yoki 1-bosishda generatsiya qiling
                </p>
              </div>

              <div className="flex space-x-2">
                <button
                  onClick={() => generatePromoCode('percentage', 20, 'OMAD')}
                  className="px-3 py-2 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border border-amber-300 text-xs font-bold rounded-2xl flex items-center space-x-1"
                  title="20% lik tezkor kod yaratish"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  <span>Tezkor 20%</span>
                </button>

                <button
                  onClick={() => setIsCreatingPromo(true)}
                  className="px-3.5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 active:scale-95 text-white font-bold text-xs rounded-2xl flex items-center space-x-1.5 shadow-md shadow-purple-600/20"
                >
                  <Plus className="w-4 h-4" />
                  <span>Yangi Promokod</span>
                </button>
              </div>
            </div>

            {/* Promo Codes List */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {promoCodes.map(promo => (
                <div 
                  key={promo.id} 
                  className={`p-4 rounded-3xl border transition-all shadow-2xs hover:shadow-md ${
                    promo.isActive 
                      ? 'bg-white dark:bg-slate-900 border-gray-100 dark:border-slate-800' 
                      : 'bg-red-50/30 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start space-x-3">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-400 to-orange-500 text-white flex items-center justify-center font-black text-lg shadow-sm">
                        <Ticket className="w-6 h-6" />
                      </div>

                      <div>
                        <div className="flex items-center space-x-2">
                          <h4 className="font-mono font-black text-sm text-gray-900 dark:text-white tracking-wide">
                            {promo.code}
                          </h4>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            promo.isActive ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300' : 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                          }`}>
                            {promo.isActive ? 'Faol ✅' : 'To\'xtatilgan ⏸️'}
                          </span>
                        </div>

                        <p className="text-xs font-black text-emerald-700 dark:text-emerald-400 mt-1">
                          {promo.discountType === 'percentage' 
                            ? `Chegirma: -${promo.discountValue}%` 
                            : `Chegirma: -${promo.discountValue.toLocaleString('ru-RU')} so'm`}
                        </p>

                        <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                          Min. buyurtma: {promo.minOrderAmount.toLocaleString('ru-RU')} so'm | Ishlatildi: {promo.usedCount} marta
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-1.5">
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(`🔥 JanGO yetkazish xizmatida maxsus promokod: ${promo.code}\nChegirma: ${promo.discountType === 'percentage' ? `${promo.discountValue}%` : `${promo.discountValue.toLocaleString('ru-RU')} so'm`}!\n👉 ${window.location.origin}`);
                          showSaved(`"${promo.code}" promokodi nusxalandi!`);
                        }}
                        className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 hover:bg-purple-600 hover:text-white transition-colors"
                        title="Telegram uchun nusxalash"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => togglePromoCodeStatus(promo.id)}
                        className="p-2 rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 hover:bg-gray-200 transition-colors"
                        title={promo.isActive ? "To'xtatish" : "Faollashtirish"}
                      >
                        {promo.isActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      </button>

                      <button
                        onClick={() => deletePromoCode(promo.id)}
                        className="p-2 rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-400 hover:text-red-600 transition-colors"
                        title="O'chirish"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 4: FOYDALAR PROGNOZI (AI FINANCIAL FORECASTING) */}
        {/* ============================================================== */}
        {activeTab === 'profit_forecast' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white flex items-center space-x-2">
                  <TrendingUp className="w-5 h-5 text-emerald-600" />
                  <span>Moliyaviy Tahlil & Foydalar Prognozi</span>
                </h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Platforma, Restoranlar va Kuryerlar daromadlarining sun'iy intellekt modeli bo'yicha hisoblangan prognozi
                </p>
              </div>

              {/* Period Switcher */}
              <div className="flex p-1 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl">
                {(['daily', 'weekly', 'monthly'] as const).map(p => (
                  <button
                    key={p}
                    onClick={() => setForecastPeriod(p)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all ${
                      forecastPeriod === p
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-gray-600 dark:text-slate-400'
                    }`}
                  >
                    {p === 'daily' ? 'Kunlik' : p === 'weekly' ? 'Haftalik' : 'Oylik'}
                  </button>
                ))}
              </div>
            </div>

            {/* 3 Pillar Forecast Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              
              {/* 1. PLATFORM NET PROFIT FORECAST */}
              <div className="p-5 bg-gradient-to-br from-purple-700 to-indigo-900 text-white rounded-3xl shadow-xl space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-purple-200 uppercase tracking-wider">🏢 JanGO Kompaniya Foydasi</span>
                  <span className="px-2 py-0.5 bg-emerald-400/20 text-emerald-300 text-[10px] font-black rounded-full">
                    +{profitForecast.platformProfit.growthRate}% o'sish
                  </span>
                </div>

                <div>
                  <span className="text-3xl font-black">
                    {(profitForecast.platformProfit.netProfit * (forecastPeriod === 'daily' ? 0.033 : forecastPeriod === 'weekly' ? 0.23 : 1)).toLocaleString('ru-RU')}
                  </span>
                  <span className="text-sm font-bold text-purple-200 ml-1.5">so'm sof foyda</span>
                </div>

                <div className="space-y-2 text-xs text-purple-100 border-t border-purple-500/30 pt-3">
                  <div className="flex justify-between">
                    <span>Komissiya tushumi ({profitForecast.platformProfit.commissionRate}%):</span>
                    <span className="font-bold">+{profitForecast.platformProfit.commissionIncome.toLocaleString('ru-RU')} so'm</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Yetkazish xizmati daromadi:</span>
                    <span className="font-bold">+{profitForecast.platformProfit.deliveryIncome.toLocaleString('ru-RU')} so'm</span>
                  </div>
                  <div className="flex justify-between text-purple-300">
                    <span>Server & operatsion xarajatlar:</span>
                    <span>-{profitForecast.platformProfit.operatingCosts.toLocaleString('ru-RU')} so'm</span>
                  </div>
                </div>
              </div>

              {/* 2. RESTAURANTS PROFIT FORECAST */}
              <div className="p-5 bg-gradient-to-br from-amber-600 to-orange-700 text-white rounded-3xl shadow-xl space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-200 uppercase tracking-wider">🍳 Restoranlar Sof Foydasi</span>
                  <span className="px-2 py-0.5 bg-white/20 text-white text-[10px] font-black rounded-full">
                    Marja: 50%
                  </span>
                </div>

                <div>
                  <span className="text-3xl font-black">
                    {(profitForecast.restaurantForecast.netKitchenProfit * (forecastPeriod === 'daily' ? 0.033 : forecastPeriod === 'weekly' ? 0.23 : 1)).toLocaleString('ru-RU')}
                  </span>
                  <span className="text-sm font-bold text-amber-200 ml-1.5">so'm oshxona foydasi</span>
                </div>

                <div className="space-y-2 text-xs text-amber-100 border-t border-amber-500/30 pt-3">
                  <div className="flex justify-between">
                    <span>Umumiy taom savdosi:</span>
                    <span className="font-bold">{profitForecast.restaurantForecast.projectedRevenue.toLocaleString('ru-RU')} so'm</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Mahsulot tannarxi ({profitForecast.restaurantForecast.foodCostMargin}%):</span>
                    <span>Xomashyo xarajati</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Eng ko'p sotilgan taom:</span>
                    <span className="font-bold underline">{profitForecast.restaurantForecast.topDishName}</span>
                  </div>
                </div>
              </div>

              {/* 3. COURIER EARNINGS FORECAST */}
              <div className="p-5 bg-gradient-to-br from-emerald-600 to-teal-800 text-white rounded-3xl shadow-xl space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-200 uppercase tracking-wider">🛵 Kuryerlar Ish Haqi Jamg'armasi</span>
                  <span className="px-2 py-0.5 bg-white/20 text-white text-[10px] font-black rounded-full">
                    {profitForecast.courierForecast.activeCouriersCount} ta kuryer
                  </span>
                </div>

                <div>
                  <span className="text-3xl font-black">
                    {(profitForecast.courierForecast.totalEarningsPool * (forecastPeriod === 'daily' ? 0.033 : forecastPeriod === 'weekly' ? 0.23 : 1)).toLocaleString('ru-RU')}
                  </span>
                  <span className="text-sm font-bold text-emerald-200 ml-1.5">so'm kuryerlarga to'lanadi</span>
                </div>

                <div className="space-y-2 text-xs text-emerald-100 border-t border-emerald-500/30 pt-3">
                  <div className="flex justify-between">
                    <span>1 ta yetkazish haqi:</span>
                    <span className="font-bold">+{profitForecast.courierForecast.averagePayoutPerOrder.toLocaleString('ru-RU')} so'm</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Kuryer o'rtacha oylik maoshi:</span>
                    <span className="font-bold">~{profitForecast.courierForecast.avgCourierMonthlyPayout.toLocaleString('ru-RU')} so'm</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Yetkazishlar soni:</span>
                    <span className="font-bold">{profitForecast.courierForecast.totalDeliveries} ta safar</span>
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 5: TIZIM VA BIZNES SOZLAMALARI (APP SETTINGS CMS) */}
        {/* ============================================================== */}
        {activeTab === 'settings_cms' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white flex items-center space-x-2">
                  <Settings className="w-5 h-5 text-purple-600" />
                  <span>Tizim & Biznes Qoidalari Sozlamalari</span>
                </h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Yetkazish narxi, bepul yetkazish limiti, kuryer haqi va komissiyalarni bir zumda yangilang
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveSettings} className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xs space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                {/* Brand Name */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Ilova / Brend Nomi
                  </label>
                  <input
                    type="text"
                    value={localSettings.brandName}
                    onChange={(e) => setLocalSettings({ ...localSettings, brandName: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white"
                  />
                </div>

                {/* Slogan */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Ilova Shiori (Slogan)
                  </label>
                  <input
                    type="text"
                    value={localSettings.brandSubName}
                    onChange={(e) => setLocalSettings({ ...localSettings, brandSubName: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white"
                  />
                </div>

                {/* Default Delivery Fee */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Standart Yetkazish Narxi (so'mda)
                  </label>
                  <input
                    type="number"
                    value={localSettings.defaultDeliveryFee}
                    onChange={(e) => setLocalSettings({ ...localSettings, defaultDeliveryFee: Number(e.target.value) })}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-400"
                  />
                </div>

                {/* Free Delivery Threshold */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Bepul Yetkazish Chegarasi (so'mda)
                  </label>
                  <input
                    type="number"
                    value={localSettings.freeDeliveryThreshold}
                    onChange={(e) => setLocalSettings({ ...localSettings, freeDeliveryThreshold: Number(e.target.value) })}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-400"
                  />
                </div>

                {/* Courier Payout per Order */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Kuryerga To'lanadigan Haq (1 ta buyurtma uchun)
                  </label>
                  <input
                    type="number"
                    value={localSettings.courierPayoutPerOrder}
                    onChange={(e) => setLocalSettings({ ...localSettings, courierPayoutPerOrder: Number(e.target.value) })}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-blue-700 dark:text-blue-400"
                  />
                </div>

                {/* Platform Commission Rate */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Platforma Komissiyasi (%)
                  </label>
                  <input
                    type="number"
                    value={localSettings.platformCommissionRate}
                    onChange={(e) => setLocalSettings({ ...localSettings, platformCommissionRate: Number(e.target.value) })}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-purple-700 dark:text-purple-300"
                  />
                </div>

                {/* Cashback Percent */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Mijoz Keshbek Foizi (J-Coins %)
                  </label>
                  <input
                    type="number"
                    value={localSettings.cashbackPercent}
                    onChange={(e) => setLocalSettings({ ...localSettings, cashbackPercent: Number(e.target.value) })}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-amber-600 dark:text-amber-400"
                  />
                </div>

                {/* Delivery Notice */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Yetkazish muddati ko'rsatkichi (O'zbekcha)
                  </label>
                  <input
                    type="text"
                    value={localSettings.deliveryNoticeUz}
                    onChange={(e) => setLocalSettings({ ...localSettings, deliveryNoticeUz: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white"
                  />
                </div>

                {/* Shrift / Font Family Tanlovi */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    🔤 Dastur Shrifti (Font Family)
                  </label>
                  <select
                    value={localSettings.fontFamily || 'Plus Jakarta Sans'}
                    onChange={(e) => setLocalSettings({ ...localSettings, fontFamily: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                  >
                    <option value="Plus Jakarta Sans">Plus Jakarta Sans (Standart zamonaviy)</option>
                    <option value="Inter">Inter (Aniq va zamonaviy UI)</option>
                    <option value="Poppins">Poppins (Dumaloq va yorqin)</option>
                    <option value="Outfit">Outfit (Minimalist va toza)</option>
                    <option value="Rubik">Rubik (Yumshoq burchaklar)</option>
                  </select>
                </div>

                {/* Asosiy Brend Rangi */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    🎨 Brend Asosiy Rangi (Accent Color)
                  </label>
                  <div className="flex items-center space-x-2">
                    <input
                      type="color"
                      value={localSettings.accentColor || '#10b981'}
                      onChange={(e) => setLocalSettings({ ...localSettings, accentColor: e.target.value })}
                      className="w-10 h-9 rounded-xl border border-gray-200 dark:border-slate-700 cursor-pointer p-0.5 bg-transparent"
                    />
                    <input
                      type="text"
                      value={localSettings.accentColor || '#10b981'}
                      onChange={(e) => setLocalSettings({ ...localSettings, accentColor: e.target.value })}
                      className="flex-1 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white"
                      placeholder="#10b981"
                    />
                  </div>
                </div>

                {/* Support Phone */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    📞 Support / Call-markaz Telefoni
                  </label>
                  <input
                    type="text"
                    value={localSettings.supportPhone || '+998 (71) 200-88-00'}
                    onChange={(e) => setLocalSettings({ ...localSettings, supportPhone: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white"
                  />
                </div>

                {/* Support Telegram */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    💬 Support Telegram Username / Bot
                  </label>
                  <input
                    type="text"
                    value={localSettings.supportTelegram || '@Jangoo_Tezkor_bot'}
                    onChange={(e) => setLocalSettings({ ...localSettings, supportTelegram: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white"
                  />
                </div>

                {/* Support Address */}
                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    🏢 Bosh Ofis Manzili (Buvayda markaz)
                  </label>
                  <input
                    type="text"
                    value={localSettings.supportAddressUz || "Buvayda tumani, Yangiqo'rg'on shaharchasi, Mustaqillik shoh ko'chasi, 1-uy"}
                    onChange={(e) => setLocalSettings({ ...localSettings, supportAddressUz: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white"
                  />
                </div>

                {/* Support Working Hours */}
                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    ⏰ Ish Rejimi / Ish Vaqtlari
                  </label>
                  <input
                    type="text"
                    value={localSettings.supportWorkingHours || '24/7 (Har kuni tunu-kun)'}
                    onChange={(e) => setLocalSettings({ ...localSettings, supportWorkingHours: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex justify-end">
                <button
                  type="submit"
                  className="px-6 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-black text-xs shadow-lg shadow-purple-600/20 active:scale-95 transition-all"
                >
                  Barcha Sozlamalarni Saqlash ✨
                </button>
              </div>
            </form>

            {/* Super Admin / DevOps Login & Parolini O'zgartirish */}
            <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-purple-200 dark:border-purple-800 shadow-2xs space-y-4">
              <div className="flex items-center space-x-2">
                <KeyRound className="w-5 h-5 text-purple-600" />
                <div>
                  <h4 className="font-black text-sm text-gray-900 dark:text-white">
                    🔐 Super Admin & DevOps Kirish Ma'lumotlarini O'zgartirish
                  </h4>
                  <p className="text-[11px] text-gray-500 dark:text-slate-400">
                    Admin login va parolini o'zgartirish (kamida 10 belgi, harf va raqam)
                  </p>
                </div>
              </div>

              <form 
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!adminNewPass || !adminCurrentPass || !adminNewLogin) {
                    alert("Iltimos, login, hozirgi va yangi parolni kiriting!");
                    return;
                  }
                  try {
                    const res = await fetch('/api/admin/change-credentials', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        currentPass: adminCurrentPass,
                        newLogin: adminNewLogin,
                        newPass: adminNewPass
                      })
                    });
                    const data = await res.json().catch(() => ({}));
                    if (res.ok) {
                      // Other sessions were revoked; keep this one with the fresh token.
                      if (data.token) setStaffToken(data.token);
                      alert("Admin paroli muvaffaqiyatli saqlandi va yangilandi! ✨");
                      setAdminNewPass('');
                      setAdminCurrentPass('');
                    } else {
                      alert(data.error || "Xatolik yuz berdi");
                    }
                  } catch {
                    alert("Server bilan aloqa yo'q. Parol o'zgartirilmadi.");
                  }
                }}
                className="space-y-3 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                      Admin Login:
                    </label>
                    <input
                      type="text"
                      value={adminNewLogin}
                      onChange={(e) => setAdminNewLogin(e.target.value)}
                      placeholder="jangoenter"
                      className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                      Hozirgi Parol:
                    </label>
                    <input
                      type="password"
                      value={adminCurrentPass}
                      onChange={(e) => setAdminCurrentPass(e.target.value)}
                      placeholder="Hozirgi parol..."
                      className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                      Yangi Maxfiy Parol:
                    </label>
                    <input
                      type="password"
                      value={adminNewPass}
                      onChange={(e) => setAdminNewPass(e.target.value)}
                      placeholder="Yangi parol..."
                      className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white"
                      required
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black text-xs shadow-md active:scale-95 transition-all flex items-center space-x-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Admin Parolini Yangilash 🔐</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 5.5: DEVOPS & CLOUDFLARE D1 CONSOLE */}
        {/* ============================================================== */}
        {activeTab === 'devops_console' && (
          <DevOpsConsole />
        )}

        {/* ============================================================== */}
        {/* TAB 6: BARCHA HARAKATLAR TARIXI (AUDIT LOGS) */}
        {/* ============================================================== */}
        {activeTab === 'audit_logs' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white flex items-center space-x-2">
                  <Activity className="w-5 h-5 text-indigo-600" />
                  <span>Tizimdagi Barcha Harakatlar Tarixi (Audit Log)</span>
                </h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Mijozlar, Oshxonalar, Kuryerlar va Admin tomonidan bajarilgan har bir amalning to'liq qaydlari
                </p>
              </div>

              <button
                onClick={clearAuditLogs}
                className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-400 hover:text-red-600 text-xs font-bold"
              >
                Tarixni tozalash
              </button>
            </div>

            {/* Role Filter Chips */}
            <div className="flex space-x-2 overflow-x-auto no-scrollbar">
              {[
                { id: 'all' as const, label: 'Barchasi' },
                { id: 'customer' as const, label: '👤 Mijozlar' },
                { id: 'restaurant' as const, label: '🍳 Restoranlar' },
                { id: 'courier' as const, label: '🛵 Kuryerlar' },
                { id: 'admin' as const, label: '🛡️ Admin' },
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setAuditRoleFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all ${
                    auditRoleFilter === f.id
                      ? 'bg-purple-600 text-white font-black shadow-xs'
                      : 'bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Logs List */}
            <div className="p-4 bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xs space-y-3">
              {filteredLogs.map(log => (
                <div 
                  key={log.id} 
                  className="p-3 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-750 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="flex items-start space-x-3">
                    <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-bold ${
                      log.role === 'customer' ? 'bg-emerald-100 text-emerald-800' :
                      log.role === 'restaurant' ? 'bg-amber-100 text-amber-800' :
                      log.role === 'courier' ? 'bg-blue-100 text-blue-800' :
                      'bg-purple-100 text-purple-800'
                    }`}>
                      {log.role === 'customer' ? '👤' :
                       log.role === 'restaurant' ? '🍳' :
                       log.role === 'courier' ? '🛵' : '🛡️'}
                    </span>

                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-extrabold text-gray-900 dark:text-white">{log.actorName}</span>
                        <span className="font-black text-[10px] text-purple-600 dark:text-purple-400">&bull; {log.action}</span>
                      </div>
                      <p className="text-gray-600 dark:text-slate-300 mt-0.5">{log.details}</p>
                    </div>
                  </div>

                  <span className="text-[10px] text-gray-400 font-mono shrink-0">
                    {log.timestamp}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 7: XODIMLAR & KIRISH HUQUQLARI (STAFF CREDENTIALS CMS) */}
        {/* ============================================================== */}
        {activeTab === 'staff_cms' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white">Xodimlar & Kirish Huquqlari Generatori</h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Oshxona va Kuryerlar uchun shaxsiy login & parollarni yarating, parollarni yangilang va Telegramga yuboring
                </p>
              </div>

              <button
                onClick={() => {
                  handleGenerateStaffCredentials();
                  setIsCreatingStaff(true);
                }}
                className="px-3.5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 active:scale-95 text-white font-bold text-xs rounded-2xl flex items-center space-x-1.5 shadow-md shadow-purple-600/20"
              >
                <Plus className="w-4 h-4" />
                <span>Yangi Xodim Yaratish</span>
              </button>
            </div>

            {/* Staff Search & Role Filter */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                  placeholder="Xodim ismi, login yoki roli bo'yicha qidirish..."
                  className="w-full px-4 py-2.5 pl-10 rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-xs font-semibold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 focus:outline-hidden focus:border-purple-600"
                />
                <Search className="w-4 h-4 text-gray-400 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>

              <div className="flex space-x-1.5 shrink-0">
                {[
                  { id: 'all', label: 'Barchasi', icon: '👥' },
                  { id: 'courier', label: 'Kuryerlar', icon: '🛵' },
                  { id: 'restaurant', label: 'Oshxona', icon: '🍳' },
                ].map(filterTab => (
                  <button
                    key={filterTab.id}
                    type="button"
                    onClick={() => setStaffFilterRole(filterTab.id as any)}
                    className={`px-3 py-2 rounded-2xl text-xs font-bold transition-all flex items-center space-x-1 ${
                      staffFilterRole === filterTab.id
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-gray-600 dark:text-slate-300 border border-gray-200 dark:border-slate-800 hover:bg-gray-50'
                    }`}
                  >
                    <span>{filterTab.icon}</span>
                    <span>{filterTab.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Staff Accounts List */}
            <div className="space-y-3">
              {filteredStaff.map(acc => {
                const isRest = acc.role === 'restaurant';

                return (
                  <div 
                    key={acc.id} 
                    className={`p-4 rounded-3xl border transition-all shadow-2xs hover:shadow-md ${
                      acc.isActive 
                        ? 'bg-white dark:bg-slate-900 border-gray-100 dark:border-slate-800' 
                        : 'bg-red-50/30 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-start space-x-3">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black shrink-0 ${
                          isRest ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800' : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800'
                        }`}>
                          {isRest ? <ChefHat className="w-6 h-6" /> : <Bike className="w-6 h-6" />}
                        </div>

                        <div>
                          <div className="flex items-center space-x-2">
                            <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">{acc.name}</h4>
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase ${
                              isRest ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300' : 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                            }`}>
                              {isRest ? 'Restoran / Oshxona' : 'Tezkor Kuryer'}
                            </span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              acc.isActive ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300' : 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                            }`}>
                              {acc.isActive ? 'Faol' : 'Bloklangan'}
                            </span>
                          </div>

                          {isRest && acc.branchName && (
                            <p className="text-xs text-gray-600 dark:text-slate-400 font-semibold mt-1">
                              🏢 Filial: <span className="text-amber-700 dark:text-amber-400">{acc.branchName}</span>
                            </p>
                          )}

                          <div className="flex items-center space-x-3 mt-2 text-xs">
                            <div className="p-1.5 px-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-mono text-[11px]">
                              <span className="text-gray-500 dark:text-slate-400">Login: </span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-black">{acc.login}</span>
                            </div>
                            <div className="p-1.5 px-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-mono text-[11px]">
                              <span className="text-gray-500 dark:text-slate-400">Parol: </span>
                              <span className="text-amber-700 dark:text-amber-400 font-black">{acc.pass}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center space-x-1.5">
                        <button
                          onClick={() => openEditStaff(acc)}
                          className="p-2 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-purple-100 dark:hover:bg-purple-950 text-gray-600 dark:text-slate-300 hover:text-purple-700 text-xs font-bold transition-colors"
                          title="Ma'lumotlarni tahrirlash"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => handleCopyStaffCredentials(acc)}
                          className="px-3 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-600 text-purple-700 dark:text-purple-300 hover:text-white text-xs font-bold flex items-center space-x-1.5 transition-colors border border-purple-200 dark:border-purple-800"
                          title="Telegram uchun nusxa olish"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Nusxalash</span>
                        </button>

                        <button
                          onClick={async () => {
                            const result = await resetStaffPassword(acc.id);
                            if (result.ok) showSaved(`"${acc.name}" uchun yangi parol: ${result.data?.pass}`);
                          }}
                          className="p-2 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-amber-950 text-gray-600 dark:text-slate-300 hover:text-amber-700 text-xs font-bold transition-colors"
                          title="Yangi parol berish (Reset)"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => toggleStaffAccountStatus(acc.id)}
                          className={`p-2 rounded-xl border text-xs font-bold transition-colors ${
                            acc.isActive ? 'bg-gray-100 dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600' : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          }`}
                          title={acc.isActive ? "Bloklash" : "Faollashtirish"}
                        >
                          {acc.isActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        </button>

                        <button
                          onClick={() => deleteStaffAccount(acc.id)}
                          className="p-2 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-gray-400 dark:text-slate-400 hover:text-red-600 transition-colors"
                          title="O'chirish"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 8: TAOMLAR VA RASMLAR CMS */}
        {/* ============================================================== */}
        {activeTab === 'menu_cms' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white">Taomlar, Nomlar va Rasmlar Tahrirlagichi</h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">Har qanday taom rasmini (upload fayl), nomini va narxini o'zgartiring</p>
              </div>

              <button
                onClick={() => {
                  const newP: Product = {
                    id: `p-${Date.now()}`,
                    categoryId: categories[0]?.id || 'lavash',
                    titleUz: '',
                    titleRu: '',
                    descriptionUz: '',
                    descriptionRu: '',
                    price: 36000,
                    image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=600&auto=format&fit=crop&q=80',
                    inStock: true
                  };
                  setEditingProduct(newP);
                  setProductImagePreview(newP.image);
                  setIsCreatingProduct(true);
                }}
                className="px-3.5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 active:scale-95 text-white font-bold text-xs rounded-2xl flex items-center space-x-1.5 shadow-md shadow-purple-600/20"
              >
                <Plus className="w-4 h-4" />
                <span>Yangi Taom</span>
              </button>
            </div>

            {/* Live Search */}
            <div className="relative">
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Taom nomi yoki toifasi bo'yicha qidirish..."
                className="w-full px-4 py-2.5 pl-10 rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-xs font-semibold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 focus:outline-hidden focus:border-purple-600"
              />
              <Search className="w-4 h-4 text-gray-400 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            </div>

            {/* Products List */}
            <div className="space-y-2.5">
              {filteredProducts.map(prod => (
                <div key={prod.id} className="p-3 bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xs hover:shadow-md flex items-center justify-between transition-all">
                  <div className="flex items-center space-x-3 truncate">
                    <img
                      src={prod.image}
                      alt={prod.titleUz}
                      className="w-16 h-16 rounded-2xl object-cover shrink-0 bg-gray-50 dark:bg-slate-800 border border-gray-100 dark:border-slate-800"
                    />
                    <div className="truncate">
                      <div className="flex items-center space-x-2">
                        <h4 className="font-extrabold text-sm text-gray-900 dark:text-white truncate">{prod.titleUz}</h4>
                        <span className="text-[10px] text-purple-700 dark:text-purple-300 font-bold uppercase bg-purple-50 dark:bg-purple-950/50 px-2 py-0.5 rounded-full">{prod.categoryId}</span>
                      </div>
                      <p className="text-xs text-gray-500 dark:text-slate-400 line-clamp-1 mt-0.5">{prod.descriptionUz}</p>
                      <div className="flex items-center space-x-2 mt-1">
                        <span className="text-xs font-black text-emerald-700 dark:text-emerald-400">{prod.price.toLocaleString('ru-RU')} so'm</span>
                        {prod.oldPrice && (
                          <span className="text-[10px] text-gray-400 dark:text-slate-500 line-through">{prod.oldPrice.toLocaleString('ru-RU')} so'm</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-1.5 shrink-0 ml-2">
                    <button
                      onClick={() => {
                        setEditingProduct({ ...prod });
                        setProductImagePreview(prod.image);
                        setIsCreatingProduct(false);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-600 text-purple-700 dark:text-purple-300 hover:text-white text-xs font-bold flex items-center space-x-1 transition-all"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Tahrirlash</span>
                    </button>
                    <button
                      onClick={() => deleteProduct(prod.id)}
                      className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-gray-400 dark:text-slate-400 hover:text-red-600 flex items-center justify-center transition-colors"
                      title="O'chirish"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 9: KATEGORIYALAR CMS */}
        {/* ============================================================== */}
        {activeTab === 'categories_cms' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white">Kategoriyalar Boshqaruvi</h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">Har qanday kategoriyani qo'shing, nomini va belgisini o'zgartiring</p>
              </div>

              <button
                onClick={() => {
                  setEditingCategory({
                    id: `cat-${Date.now()}`,
                    nameUz: '',
                    nameRu: '',
                    icon: '🍕',
                    badge: ''
                  });
                  setIsCreatingCategory(true);
                }}
                className="px-3.5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 active:scale-95 text-white font-bold text-xs rounded-2xl flex items-center space-x-1.5 shadow-md shadow-purple-600/20"
              >
                <Plus className="w-4 h-4" />
                <span>Yangi Kategoriya</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {categories.map(cat => (
                <div key={cat.id} className="p-3.5 bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xs hover:shadow-md transition-all flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <span className="text-2xl w-12 h-12 rounded-2xl bg-gray-50 dark:bg-slate-800 flex items-center justify-center border border-gray-100 dark:border-slate-750">
                      {cat.icon}
                    </span>
                    <div>
                      <div className="flex items-center space-x-1.5">
                        <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">{cat.nameUz}</h4>
                        {cat.badge && (
                          <span className="text-[9px] font-black px-1.5 py-0.2 bg-amber-400 text-amber-950 rounded-full">
                            {cat.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-slate-400">RU: {cat.nameRu} (ID: {cat.id})</p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-1.5">
                    <button
                      onClick={() => {
                        setEditingCategory({ ...cat });
                        setIsCreatingCategory(false);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-purple-600 hover:text-white text-gray-700 dark:text-slate-200 text-xs font-bold transition-colors"
                    >
                      Tahrirlash
                    </button>
                    <button
                      onClick={() => deleteCategory(cat.id)}
                      className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-gray-400 hover:text-red-600 transition-colors flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 10: BANNERLAR CMS */}
        {/* ============================================================== */}
        {activeTab === 'banners_cms' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white">Bosh Sahifa Promo Bannerlari</h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">Katta reklama slaydlari, rasmlari va sarlavhalarini o'zgartiring</p>
              </div>

              <button
                onClick={async () => {
                  const newB: PromoBanner = {
                    id: `b-${Date.now()}`,
                    titleUz: 'Yangi Aksiya',
                    titleRu: 'Новая Акция',
                    subtitleUz: 'Ajoyib taomlar maxsus narxlarda!',
                    subtitleRu: 'Вкусные блюда по спец ценам!',
                    image: 'https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?w=700&auto=format&fit=crop&q=80',
                    badgeUz: 'Aksiya',
                    badgeRu: 'Акция',
                    tagColor: 'bg-emerald-600',
                    buttonTextUz: 'Buyurtma berish',
                    buttonTextRu: 'Заказать'
                  };
                  const result = await addBanner(newB);
                  if (!result.ok) return; // never open the editor for a record the server does not have
                  setEditingBanner(newB);
                  setBannerImagePreview(newB.image);
                }}
                className="px-3.5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 active:scale-95 text-white font-bold text-xs rounded-2xl flex items-center space-x-1.5 shadow-md shadow-purple-600/20"
              >
                <Plus className="w-4 h-4" />
                <span>Yangi Banner</span>
              </button>
            </div>

            <div className="space-y-3">
              {banners.map(banner => (
                <div key={banner.id} className="p-4 bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xs hover:shadow-md space-y-3 transition-all">
                  <div className="flex items-start justify-between">
                    <div className="flex space-x-3 truncate">
                      <img
                        src={banner.image}
                        alt=""
                        className="w-24 h-16 rounded-2xl object-cover border border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-800 shrink-0"
                      />
                      <div className="truncate">
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 uppercase">
                          {banner.badgeUz}
                        </span>
                        <h4 className="font-extrabold text-sm text-gray-900 dark:text-white mt-1 truncate">{banner.titleUz}</h4>
                        <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5 truncate">{banner.subtitleUz}</p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-1.5 shrink-0 ml-2">
                      <button
                        onClick={() => {
                          setEditingBanner({ ...banner });
                          setBannerImagePreview(banner.image);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-600 text-purple-700 dark:text-purple-300 hover:text-white text-xs font-bold flex items-center space-x-1 transition-colors"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Tahrirlash</span>
                      </button>
                      <button
                        onClick={() => deleteBanner(banner.id)}
                        className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-gray-400 dark:text-slate-400 hover:text-red-600 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 11: STORIES CMS */}
        {/* ============================================================== */}
        {activeTab === 'stories_cms' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white">Stories (Hikoyalar) Boshqaruvi</h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">Doiraviy hikoyalar va ularning rasmlari</p>
              </div>

              <button
                onClick={async () => {
                  const newS: Story = {
                    id: `s-${Date.now()}`,
                    titleUz: 'Yangi Story',
                    titleRu: 'Новая История',
                    thumbnail: 'https://images.unsplash.com/photo-1561758033-d89a9ad46330?w=200&auto=format&fit=crop&q=80',
                    slides: [
                      {
                        id: `slide-${Date.now()}`,
                        titleUz: 'Maxsus Taklif!',
                        titleRu: 'Спец Предложение!',
                        subtitleUz: 'JanGO Tezkor yetkazish xizmatida yangilik!',
                        subtitleRu: 'Новинка в быстрой доставке JanGO!',
                        image: 'https://images.unsplash.com/photo-1561758033-d89a9ad46330?w=800&auto=format&fit=crop&q=80',
                        actionTextUz: 'Buyurtma berish'
                      }
                    ]
                  };
                  const result = await addStory(newS);
                  if (!result.ok) return;
                  setEditingStory(newS);
                  setStoryImagePreview(newS.thumbnail);
                }}
                className="px-3.5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 active:scale-95 text-white font-bold text-xs rounded-2xl flex items-center space-x-1.5 shadow-md shadow-purple-600/20"
              >
                <Plus className="w-4 h-4" />
                <span>Yangi Story</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {stories.map(story => (
                <div key={story.id} className="p-3.5 bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xs hover:shadow-md flex flex-col justify-between space-y-2 transition-all">
                  <div className="flex items-center space-x-2.5 truncate">
                    <img
                      src={story.thumbnail}
                      alt=""
                      className="w-14 h-14 rounded-2xl object-cover border border-purple-200 dark:border-purple-800 bg-gray-50 dark:bg-slate-800 shrink-0"
                    />
                    <div className="truncate">
                      <h4 className="font-extrabold text-sm text-gray-900 dark:text-white truncate">{story.titleUz}</h4>
                      <span className="text-[10px] text-gray-500 dark:text-slate-400 font-semibold">{story.slides.length} ta slayd</span>
                    </div>
                  </div>

                  <div className="flex space-x-1.5 pt-2 border-t border-gray-100 dark:border-slate-800">
                    <button
                      onClick={() => {
                        setEditingStory({ ...story });
                        setStoryImagePreview(story.thumbnail);
                      }}
                      className="flex-1 py-1.5 bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-600 text-purple-700 dark:text-purple-300 hover:text-white rounded-xl text-xs font-bold transition-colors"
                    >
                      Tahrirlash
                    </button>
                    <button
                      onClick={() => deleteStory(story.id)}
                      className="px-2.5 py-1.5 bg-gray-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-gray-400 dark:text-slate-400 hover:text-red-600 rounded-xl text-xs transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 12: FILIALLAR & DOSTUP (FULL DATABASE CRUD) */}
        {/* ============================================================== */}
        {activeTab === 'branches' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white">Restoran Filiallari & Dostup Boshqaruvi</h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Filiallarni qo'shish, ma'lumotlarini to'liq tahrirlash, ruxsat berish va o'chirish (Cloudflare D1 bazasida saqlanadi)
                </p>
              </div>

              <button
                onClick={openCreateBranch}
                className="px-3.5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 active:scale-95 text-white font-bold text-xs rounded-2xl flex items-center justify-center space-x-1.5 shadow-md shadow-purple-600/20 shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Yangi Filial Qo'shish</span>
              </button>
            </div>

            <div className="space-y-3">
              {branches.map(branch => {
                const isActive = branch.status === 'active';
                const isPending = branch.status === 'pending';
                const isBlocked = branch.status === 'blocked';

                return (
                  <div
                    key={branch.id}
                    className={`p-4 rounded-3xl border transition-all shadow-2xs hover:shadow-md ${
                      isPending 
                        ? 'bg-amber-50/70 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 ring-2 ring-amber-400/20' 
                        : isBlocked
                        ? 'bg-red-50/70 dark:bg-red-950/40 border-red-300 dark:border-red-900'
                        : 'bg-white dark:bg-slate-900 border-gray-100 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start space-x-3">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                          isPending ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400' :
                          isBlocked ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-400' :
                          'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                        }`}>
                          <Building className="w-6 h-6" />
                        </div>

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">{branch.nameUz}</h4>
                            <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${
                              isActive ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800' :
                              isPending ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 animate-pulse' :
                              'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800'
                            }`}>
                              {isActive ? 'Ruxsat Berilgan ✅' :
                               isPending ? 'Ruxsat Kutilmoqda ⏳' : 'Bloklangan 🚫'}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300">
                              ⭐ {branch.rating || 4.9}
                            </span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${branch.isOpen ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300' : 'bg-gray-200 dark:bg-slate-700 text-gray-600 dark:text-slate-400'}`}>
                              {branch.isOpen ? 'Hozir Ochiq' : 'Hozir Yopiq'}
                            </span>
                          </div>

                          <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">{branch.addressUz}</p>
                          
                          <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-gray-600 dark:text-slate-400 font-semibold">
                            <span>📞 {branch.phone}</span>
                            <span>👤 {branch.managerName}</span>
                            <span>🕒 {branch.workHours}</span>
                          </div>
                        </div>
                      </div>

                      {/* Dostup va Boshqaruv tugmalari */}
                      <div className="flex items-center space-x-1.5 shrink-0 self-end sm:self-center">
                        <button
                          onClick={() => openEditBranch(branch)}
                          className="px-3 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 text-xs font-bold flex items-center space-x-1 border border-purple-200 dark:border-purple-800 transition-colors shadow-2xs"
                          title="Filialni tahrirlash"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Tahrirlash</span>
                        </button>

                        {isPending && (
                          <button
                            onClick={() => approveBranch(branch.id)}
                            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 text-white font-black text-xs flex items-center space-x-1 shadow-md shadow-emerald-600/20 active:scale-95"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Ruxsat Berish</span>
                          </button>
                        )}

                        {isActive && (
                          <button
                            onClick={() => blockBranch(branch.id)}
                            className="px-3 py-2 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-gray-600 dark:text-slate-300 hover:text-amber-700 text-xs font-bold flex items-center space-x-1 transition-colors"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>To'xtatish</span>
                          </button>
                        )}

                        {isBlocked && (
                          <button
                            onClick={() => approveBranch(branch.id)}
                            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 text-white font-black text-xs flex items-center space-x-1 shadow-md shadow-emerald-600/20"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            <span>Qayta Yoqish</span>
                          </button>
                        )}

                        <button
                          onClick={() => {
                            if (window.confirm(`"${branch.nameUz}" filialini o'chirishni tasdiqlaysizmi?`)) {
                              void deleteBranch(branch.id).then(r => { if (r.ok) showSaved("Filial o'chirildi!"); });
                            }
                          }}
                          className="p-2 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-gray-400 dark:text-slate-400 hover:text-red-600 transition-colors"
                          title="Filialni o'chirish"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 13: MIJOZLAR BOSHQARUVI (FULL DATABASE CRUD) */}
        {/* ============================================================== */}
        {activeTab === 'customers' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white">Mijozlar Bazasi & J-Coins Boshqaruvi</h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Mijozlarni qo'shish, ma'lumotlarini tahrirlash, J-Coins bonus berish va bloklash (D1 bazasida saqlanadi)
                </p>
              </div>

              <button
                onClick={openCreateCustomer}
                className="px-3.5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 active:scale-95 text-white font-bold text-xs rounded-2xl flex items-center justify-center space-x-1.5 shadow-md shadow-purple-600/20 shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Yangi Mijoz Qo'shish</span>
              </button>
            </div>

            <div className="relative">
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Mijoz ismi, telefoni yoki Telegram username bo'yicha qidirish..."
                className="w-full px-4 py-2.5 pl-10 rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-xs font-semibold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 focus:outline-hidden focus:border-purple-600"
              />
              <Search className="w-4 h-4 text-gray-400 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            </div>

            <div className="space-y-3">
              {filteredCustomers.map(customer => (
                <div key={customer.id} className="p-4 bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xs hover:shadow-md transition-all">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    
                    {/* User profile & contact */}
                    <div className="flex items-center space-x-3">
                      <div className="w-12 h-12 rounded-2xl bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 flex items-center justify-center font-black text-base shrink-0 border border-purple-200 dark:border-purple-800">
                        {customer.name ? customer.name[0] : 'U'}
                      </div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">{customer.name}</h4>
                          <span className="text-[11px] text-gray-400 dark:text-slate-400 font-mono">@{customer.username || 'mijoz'}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${customer.isBlocked ? 'bg-red-50 dark:bg-red-950/60 text-red-600 border border-red-200' : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 border border-emerald-200'}`}>
                            {customer.isBlocked ? 'Bloklangan' : 'Faol'}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5 font-medium">{customer.phone}</p>
                        
                        <div className="flex items-center space-x-3 mt-1.5 text-xs">
                          <span className="px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-black text-[11px] border border-amber-200 dark:border-amber-900">
                            🪙 {(customer.coins || 0).toLocaleString('ru-RU')} J-Coins
                          </span>
                          <span className="text-gray-400 dark:text-slate-500 text-[11px]">
                            {customer.ordersCount || 0} buyurtma &bull; {(customer.totalSpent || 0).toLocaleString('ru-RU')} so'm
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Quick Bonus & Action buttons */}
                    <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-center">
                      {/* Quick Bonus Buttons */}
                      <span className="text-[10px] text-gray-400 dark:text-slate-500 font-bold hidden md:inline">Bonus:</span>
                      <button
                        onClick={() => {
                          void bonusCustomerCoins(customer.id, 5000).then(r => {
                            if (r.ok) showSaved(`"${customer.name}" ga +5,000 J-Coins taqdim etildi!`);
                          });
                        }}
                        className="px-2 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-black transition-colors"
                        title="+5,000 J-Coins bonus berish"
                      >
                        +5k 🪙
                      </button>

                      <button
                        onClick={() => {
                          void bonusCustomerCoins(customer.id, 10000).then(r => {
                            if (r.ok) showSaved(`"${customer.name}" ga +10,000 J-Coins taqdim etildi!`);
                          });
                        }}
                        className="px-2 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-black transition-colors"
                        title="+10,000 J-Coins bonus berish"
                      >
                        +10k 🪙
                      </button>

                      <button
                        onClick={() => {
                          void bonusCustomerCoins(customer.id, 25000).then(r => {
                            if (r.ok) showSaved(`"${customer.name}" ga +25,000 J-Coins taqdim etildi!`);
                          });
                        }}
                        className="px-2 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-black transition-colors"
                        title="+25,000 J-Coins bonus berish"
                      >
                        +25k 🪙
                      </button>

                      {/* Edit Customer */}
                      <button
                        onClick={() => openEditCustomer(customer)}
                        className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-600 text-purple-700 dark:text-purple-300 hover:text-white text-xs font-bold transition-colors border border-purple-200 dark:border-purple-800"
                        title="Mijozni tahrirlash"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      {/* Block/Unblock toggle */}
                      <button
                        onClick={() => toggleCustomerBlock(customer.id)}
                        className={`p-2 rounded-xl text-xs font-bold transition-colors ${
                          customer.isBlocked ? 'bg-red-600 text-white' : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700'
                        }`}
                        title={customer.isBlocked ? "Blokdan chiqarish" : "Bloklash"}
                      >
                        {customer.isBlocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      </button>

                      {/* Delete Customer */}
                      <button
                        onClick={() => {
                          if (window.confirm(`"${customer.name}" mijozini o'chirishni tasdiqlaysizmi?`)) {
                            void deleteCustomer(customer.id).then(r => { if (r.ok) showSaved("Mijoz o'chirildi!"); });
                          }
                        }}
                        className="p-2 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-gray-400 dark:text-slate-400 hover:text-red-600 transition-colors"
                        title="Mijozni o'chirish"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MODAL 1: EDIT / CREATE PRODUCT */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 max-h-[90vh] overflow-y-auto animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">
              {isCreatingProduct ? "Yangi Taom Qo'shish" : "Taomni Tahrirlash"}
            </h3>

            <form onSubmit={handleSaveProduct} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Taom Rasmi (Fayl yuklash yoki URL)
                </label>
                {productImagePreview && (
                  <div className="relative mb-2 rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-700 h-36 bg-gray-50 dark:bg-slate-800 flex items-center justify-center">
                    <img src={productImagePreview} alt="" className="w-full h-full object-cover" />
                  </div>
                )}
                
                <div className="flex items-center space-x-2">
                  <label className="flex-1 cursor-pointer py-2.5 px-3 rounded-2xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/50 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors shadow-2xs">
                    <Upload className="w-4 h-4" />
                    <span>Fayldan yuklash / Kamera</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleFileUpload(e, 'product')}
                      className="hidden"
                    />
                  </label>
                </div>

                <input
                  type="text"
                  value={editingProduct.image}
                  onChange={(e) => {
                    setEditingProduct({ ...editingProduct, image: e.target.value });
                    setProductImagePreview(e.target.value);
                  }}
                  placeholder="yoki rasm havolasi (URL)..."
                  className="mt-2 w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Taom nomi (O'zbekcha)</label>
                <input
                  type="text"
                  value={editingProduct.titleUz}
                  onChange={(e) => setEditingProduct({ ...editingProduct, titleUz: e.target.value })}
                  required
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Narxi (so'mda)</label>
                <input
                  type="number"
                  value={editingProduct.price}
                  onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Kategoriya</label>
                <select
                  value={editingProduct.categoryId}
                  onChange={(e) => setEditingProduct({ ...editingProduct, categoryId: e.target.value })}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                >
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>{c.nameUz}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Tavsif (Tarkibi)</label>
                <textarea
                  value={editingProduct.descriptionUz}
                  onChange={(e) => setEditingProduct({ ...editingProduct, descriptionUz: e.target.value })}
                  rows={2}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="flex-1 py-3 rounded-2xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-xs font-bold hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-black shadow-lg shadow-purple-600/20 active:scale-95"
                >
                  Saqlash
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: EDIT BANNER */}
      {editingBanner && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 max-h-[90vh] overflow-y-auto animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">Banner Tahrirlagichi</h3>

            <form onSubmit={handleSaveBanner} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Banner Rasmi (Fayl yuklash yoki URL)
                </label>
                {bannerImagePreview && (
                  <div className="relative mb-2 rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-700 h-36 bg-gray-50 dark:bg-slate-800 flex items-center justify-center">
                    <img src={bannerImagePreview} alt="" className="w-full h-full object-cover" />
                  </div>
                )}

                <label className="cursor-pointer py-2.5 px-3 rounded-2xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/50 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors shadow-2xs">
                  <Upload className="w-4 h-4" />
                  <span>Banner rasmini fayldan yuklash</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileUpload(e, 'banner')}
                    className="hidden"
                  />
                </label>

                <input
                  type="text"
                  value={editingBanner.image}
                  onChange={(e) => {
                    setEditingBanner({ ...editingBanner, image: e.target.value });
                    setBannerImagePreview(e.target.value);
                  }}
                  placeholder="yoki rasm URL manzili..."
                  className="mt-2 w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Sarlavha (O'zbekcha)</label>
                <input
                  type="text"
                  value={editingBanner.titleUz}
                  onChange={(e) => setEditingBanner({ ...editingBanner, titleUz: e.target.value })}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Kichik matn (Subtitle)</label>
                <input
                  type="text"
                  value={editingBanner.subtitleUz}
                  onChange={(e) => setEditingBanner({ ...editingBanner, subtitleUz: e.target.value })}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button"
                  onClick={() => setEditingBanner(null)}
                  className="flex-1 py-3 rounded-2xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-xs font-bold hover:bg-gray-200"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-black shadow-lg shadow-purple-600/20 active:scale-95"
                >
                  Saqlash
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: EDIT STORY */}
      {editingStory && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 max-h-[90vh] overflow-y-auto animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">Story Hikoyasi Tahrirlagichi</h3>

            <form onSubmit={handleSaveStory} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Story Muqova Rasmi (Thumbnail)
                </label>
                {storyImagePreview && (
                  <div className="relative mb-2 rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-700 h-32 bg-gray-50 dark:bg-slate-800 flex items-center justify-center">
                    <img src={storyImagePreview} alt="" className="w-full h-full object-cover" />
                  </div>
                )}

                <label className="cursor-pointer py-2.5 px-3 rounded-2xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/50 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors shadow-2xs">
                  <Upload className="w-4 h-4" />
                  <span>Story rasmini yuklash</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileUpload(e, 'story')}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Story Nomi (UZ)</label>
                <input
                  type="text"
                  value={editingStory.titleUz}
                  onChange={(e) => setEditingStory({ ...editingStory, titleUz: e.target.value })}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button"
                  onClick={() => setEditingStory(null)}
                  className="flex-1 py-3 rounded-2xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-xs font-bold hover:bg-gray-200"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-black shadow-lg shadow-purple-600/20 active:scale-95"
                >
                  Saqlash
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: CATEGORY CMS MODAL */}
      {editingCategory && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">
              {isCreatingCategory ? "Yangi Kategoriya Qo'shish" : "Kategoriyani Tahrirlash"}
            </h3>

            <form onSubmit={handleSaveCategory} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Kategoriya Belgisi (Emoji)
                </label>
                <input
                  type="text"
                  value={editingCategory.icon}
                  onChange={(e) => setEditingCategory({ ...editingCategory, icon: e.target.value })}
                  placeholder="Masalan: 🌯 yoki 🍔"
                  required
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-base font-bold text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Nomi (O'zbekcha)
                </label>
                <input
                  type="text"
                  value={editingCategory.nameUz}
                  onChange={(e) => setEditingCategory({ ...editingCategory, nameUz: e.target.value })}
                  placeholder="Masalan: Lavash"
                  required
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Nomi (Ruscha)
                </label>
                <input
                  type="text"
                  value={editingCategory.nameRu}
                  onChange={(e) => setEditingCategory({ ...editingCategory, nameRu: e.target.value })}
                  placeholder="Masalan: Лаваш"
                  required
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Nishon / Badge (Ixtiyoriy)
                </label>
                <input
                  type="text"
                  value={editingCategory.badge || ''}
                  onChange={(e) => setEditingCategory({ ...editingCategory, badge: e.target.value })}
                  placeholder="Masalan: Hit, New, %"
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  className="flex-1 py-3 rounded-2xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-xs font-bold hover:bg-gray-200"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-black shadow-lg shadow-purple-600/20 active:scale-95"
                >
                  Saqlash
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: STAFF CREDENTIALS GENERATOR MODAL */}
      {isCreatingStaff && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">
              Yangi Xodim / Filial Kirishini Yaratish
            </h3>

            <form onSubmit={handleSaveStaffAccount} className="space-y-3.5">
              
              {/* Role Selection */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Xodim Roli</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNewStaffRole('restaurant');
                      handleGenerateStaffCredentials();
                    }}
                    className={`py-2.5 px-3 rounded-2xl text-xs font-black flex items-center justify-center space-x-1.5 border transition-all ${
                      newStaffRole === 'restaurant'
                        ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800 ring-2 ring-amber-400/20'
                        : 'bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700'
                    }`}
                  >
                    <ChefHat className="w-4 h-4" />
                    <span>Restoran / Oshxona</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewStaffRole('courier');
                      handleGenerateStaffCredentials();
                    }}
                    className={`py-2.5 px-3 rounded-2xl text-xs font-black flex items-center justify-center space-x-1.5 border transition-all ${
                      newStaffRole === 'courier'
                        ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-800 ring-2 ring-blue-400/20'
                        : 'bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700'
                    }`}
                  >
                    <Bike className="w-4 h-4" />
                    <span>Tezkor Kuryer</span>
                  </button>
                </div>
              </div>

              {/* Name */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Xodim yoki Filial Nomi
                </label>
                <input
                  type="text"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  placeholder={newStaffRole === 'restaurant' ? 'Masalan: Buvayda Markaz Oshxonasi' : 'Masalan: Kuryer Rustam'}
                  required
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-600"
                />
              </div>

              {/* Branch Selector if restaurant */}
              {newStaffRole === 'restaurant' && (
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Bog'langan Filial
                  </label>
                  <select
                    value={newStaffBranchId}
                    onChange={(e) => setNewStaffBranchId(e.target.value)}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                  >
                    {branches.map(b => (
                      <option key={b.id} value={b.id}>{b.nameUz}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Phone */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Telefon Raqami
                </label>
                <input
                  type="text"
                  value={newStaffPhone}
                  onChange={(e) => setNewStaffPhone(e.target.value)}
                  placeholder="+998 (90) 123-45-67"
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              {/* Generated Login & Password */}
              <div className="p-3.5 bg-gray-50 dark:bg-slate-800/80 rounded-2xl border border-gray-200 dark:border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-purple-700 dark:text-purple-300">Kirish Ma'lumotlari:</span>
                  <button
                    type="button"
                    onClick={handleGenerateStaffCredentials}
                    className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline flex items-center space-x-1"
                  >
                    <span>🎲 Qayta generatsiya</span>
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] text-gray-500 dark:text-slate-400 mb-0.5 font-bold">Login</label>
                  <input
                    type="text"
                    value={newStaffLogin}
                    onChange={(e) => setNewStaffLogin(e.target.value)}
                    required
                    className="w-full bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-black text-emerald-700 dark:text-emerald-400 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-gray-500 dark:text-slate-400 mb-0.5 font-bold">Parol</label>
                  <input
                    type="text"
                    value={newStaffPass}
                    onChange={(e) => setNewStaffPass(e.target.value)}
                    required
                    className="w-full bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-black text-amber-700 dark:text-amber-400 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button"
                  onClick={() => setIsCreatingStaff(false)}
                  className="flex-1 py-3 rounded-2xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-xs font-bold hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-black shadow-lg shadow-purple-600/20 active:scale-95"
                >
                  Yaratish va Saqlash
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: CREATE CUSTOM PROMO CODE MODAL */}
      {isCreatingPromo && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">
              Yangi Promokod Yaratish
            </h3>

            <form onSubmit={handleCreatePromo} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Chegirma Turi</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => { setPromoType('percentage'); setPromoValue(15); }}
                    className={`py-2 rounded-xl text-xs font-black border ${
                      promoType === 'percentage'
                        ? 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-300'
                        : 'bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-400 border-gray-200'
                    }`}
                  >
                    Foizli Chegirma (%)
                  </button>
                  <button
                    type="button"
                    onClick={() => { setPromoType('fixed'); setPromoValue(15000); }}
                    className={`py-2 rounded-xl text-xs font-black border ${
                      promoType === 'fixed'
                        ? 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-300'
                        : 'bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-400 border-gray-200'
                    }`}
                  >
                    Qat'iy Summa (so'm)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Chegirma Miqdori ({promoType === 'percentage' ? '%' : "so'm"})
                </label>
                <input
                  type="number"
                  value={promoValue}
                  onChange={(e) => setPromoValue(Number(e.target.value))}
                  required
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Maxsus Promokod Nomi (Ixtiyoriy, bo'sh bo'lsa avto-generatsiya bo'ladi)
                </label>
                <input
                  type="text"
                  value={promoCustomCode}
                  onChange={(e) => setPromoCustomCode(e.target.value.toUpperCase())}
                  placeholder="Masalan: NAVROZ2026 yoki JANGOO30"
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-purple-700 dark:text-purple-300 uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Minimal Buyurtma Summasi (so'm)
                </label>
                <input
                  type="number"
                  value={promoMinOrder}
                  onChange={(e) => setPromoMinOrder(Number(e.target.value))}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white"
                />
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button"
                  onClick={() => setIsCreatingPromo(false)}
                  className="flex-1 py-3 rounded-2xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-xs font-bold hover:bg-gray-200"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-black shadow-lg shadow-purple-600/20 active:scale-95"
                >
                  Promokodni Yaratish
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 7: CREATE / EDIT CUSTOMER MODAL */}
      {(isCreatingCustomer || editingCustomer) && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 max-h-[90vh] overflow-y-auto animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">
              {isCreatingCustomer ? "Yangi Mijoz Qo'shish" : "Mijoz Ma'lumotlarini Tahrirlash"}
            </h3>

            <form onSubmit={handleSaveCustomer} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Mijoz To'liq Ismi
                </label>
                <input
                  type="text"
                  value={customerFormName}
                  onChange={(e) => setCustomerFormName(e.target.value)}
                  placeholder="Masalan: Azizbek Rahimov"
                  required
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Telefon Raqami
                </label>
                <input
                  type="text"
                  value={customerFormPhone}
                  onChange={(e) => setCustomerFormPhone(e.target.value)}
                  placeholder="+998 (90) 123-45-67"
                  required
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Telegram Username (ixtiyoriy)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">@</span>
                  <input
                    type="text"
                    value={customerFormUsername}
                    onChange={(e) => setCustomerFormUsername(e.target.value.replace(/^@/, ''))}
                    placeholder="foydalanuvchi_tg"
                    className="w-full pl-7 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  J-Coins Tanga Balansi (🪙)
                </label>
                <input
                  type="number"
                  value={customerFormCoins}
                  onChange={(e) => setCustomerFormCoins(Number(e.target.value))}
                  placeholder="10000"
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-600"
                />
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="customerBlockCheck"
                  checked={customerFormBlocked}
                  onChange={(e) => setCustomerFormBlocked(e.target.checked)}
                  className="w-4 h-4 text-purple-600 rounded-sm border-gray-300"
                />
                <label htmlFor="customerBlockCheck" className="text-xs font-bold text-gray-700 dark:text-slate-300 cursor-pointer">
                  Ushbu mijozni bloklash (Buyurtma bera olmaydi)
                </label>
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingCustomer(false);
                    setEditingCustomer(null);
                  }}
                  className="flex-1 py-3 rounded-2xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-xs font-bold hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-black shadow-lg shadow-purple-600/20 active:scale-95"
                >
                  {isCreatingCustomer ? "Mijozni Qo'shish" : "Saqlash"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 8: CREATE / EDIT BRANCH MODAL */}
      {(isCreatingBranch || editingBranch) && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 max-h-[90vh] overflow-y-auto animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">
              {isCreatingBranch ? "Yangi Restoran Filiali Qo'shish" : "Filial Ma'lumotlarini Tahrirlash"}
            </h3>

            <form onSubmit={handleSaveBranch} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Filial Nomi (O'zbekcha)
                  </label>
                  <input
                    type="text"
                    value={branchFormNameUz}
                    onChange={(e) => setBranchFormNameUz(e.target.value)}
                    placeholder="Masalan: Buvayda Markaz Filiali"
                    required
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Filial Nomi (Ruscha)
                  </label>
                  <input
                    type="text"
                    value={branchFormNameRu}
                    onChange={(e) => setBranchFormNameRu(e.target.value)}
                    placeholder="Филиал Бувайда Центр"
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Filial Manzili (O'zbekcha)
                </label>
                <input
                  type="text"
                  value={branchFormAddressUz}
                  onChange={(e) => setBranchFormAddressUz(e.target.value)}
                  placeholder="Buvayda tumani, Yangiqo'rg'on shoh ko'chasi, 12"
                  required
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Filial Manzili (Ruscha)
                </label>
                <input
                  type="text"
                  value={branchFormAddressRu}
                  onChange={(e) => setBranchFormAddressRu(e.target.value)}
                  placeholder="Бувайдинский район, Янгикурган, ул. Мустакиллик, 12"
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Telefon Raqami
                  </label>
                  <input
                    type="text"
                    value={branchFormPhone}
                    onChange={(e) => setBranchFormPhone(e.target.value)}
                    placeholder="+998 (71) 200-88-00"
                    required
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Menejer / Mas'ul Ismi
                  </label>
                  <input
                    type="text"
                    value={branchFormManager}
                    onChange={(e) => setBranchFormManager(e.target.value)}
                    placeholder="Masalan: Sardor Rahimov"
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Ish Vaqtlari
                  </label>
                  <input
                    type="text"
                    value={branchFormHours}
                    onChange={(e) => setBranchFormHours(e.target.value)}
                    placeholder="09:00 - 02:00"
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Ruxsat Holati
                  </label>
                  <select
                    value={branchFormStatus}
                    onChange={(e) => setBranchFormStatus(e.target.value as any)}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                  >
                    <option value="active">Faol (Ruxsat berilgan)</option>
                    <option value="pending">Kutilmoqda</option>
                    <option value="blocked">Bloklangan</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Reyting
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={branchFormRating}
                    onChange={(e) => setBranchFormRating(Number(e.target.value))}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="branchOpenCheck"
                  checked={branchFormIsOpen}
                  onChange={(e) => setBranchFormIsOpen(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded-sm border-gray-300"
                />
                <label htmlFor="branchOpenCheck" className="text-xs font-bold text-gray-700 dark:text-slate-300 cursor-pointer">
                  Filial hozir ochiq va buyurtmalarni qabul qilmoqda
                </label>
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingBranch(false);
                    setEditingBranch(null);
                  }}
                  className="flex-1 py-3 rounded-2xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-xs font-bold hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-black shadow-lg shadow-purple-600/20 active:scale-95"
                >
                  {isCreatingBranch ? "Filialni Yaratish" : "Saqlash"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 9: EDIT STAFF ACCOUNT MODAL */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 max-h-[90vh] overflow-y-auto animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">
              Xodim / Kuryer Ma'lumotlarini Tahrirlash
            </h3>

            <form onSubmit={handleSaveStaffEdit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Xodim / Kuryer Ismi
                </label>
                <input
                  type="text"
                  value={editingStaff.name}
                  onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })}
                  required
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-purple-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Roli
                </label>
                <select
                  value={editingStaff.role}
                  onChange={(e) => setEditingStaff({ ...editingStaff, role: e.target.value as any })}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                >
                  <option value="courier">Tezkor Kuryer</option>
                  <option value="restaurant">Restoran / Oshxona</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Login
                </label>
                <input
                  type="text"
                  value={editingStaff.login}
                  onChange={(e) => setEditingStaff({ ...editingStaff, login: e.target.value })}
                  required
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Parol
                </label>
                <input
                  type="text"
                  value={editingStaff.pass}
                  onChange={(e) => setEditingStaff({ ...editingStaff, pass: e.target.value })}
                  required
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-amber-700 dark:text-amber-400 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Telefon Raqami
                </label>
                <input
                  type="text"
                  value={editingStaff.phone || ''}
                  onChange={(e) => setEditingStaff({ ...editingStaff, phone: e.target.value })}
                  placeholder="+998 (90) 123-45-67"
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              {editingStaff.role === 'restaurant' && (
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Bog'langan Filial
                  </label>
                  <select
                    value={editingStaff.branchId || ''}
                    onChange={(e) => {
                      const selB = branches.find(b => b.id === e.target.value);
                      setEditingStaff({
                        ...editingStaff,
                        branchId: e.target.value,
                        branchName: selB ? selB.nameUz : undefined
                      });
                    }}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                  >
                    {branches.map(b => (
                      <option key={b.id} value={b.id}>{b.nameUz}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="staffActiveCheck"
                  checked={editingStaff.isActive}
                  onChange={(e) => setEditingStaff({ ...editingStaff, isActive: e.target.checked })}
                  className="w-4 h-4 text-purple-600 rounded-sm border-gray-300"
                />
                <label htmlFor="staffActiveCheck" className="text-xs font-bold text-gray-700 dark:text-slate-300 cursor-pointer">
                  Hisob faol (tizimga kirishga ruxsat bor)
                </label>
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="flex-1 py-3 rounded-2xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-xs font-bold hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-black shadow-lg shadow-purple-600/20 active:scale-95"
                >
                  Saqlash
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. RIGHT-SIDE MENU DRAWER (O'ng tarafdagi bo'limlar menyusi) */}
      {isCornerMenuOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end animate-fadeIn">
          <div className="absolute inset-0" onClick={() => setIsCornerMenuOpen(false)} />

          <div className="relative z-10 w-full max-w-xs sm:max-w-sm bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 h-full shadow-2xl border-l border-gray-100 dark:border-slate-800 flex flex-col animate-slideLeft">
            {/* Drawer Header */}
            <div className="p-4 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-purple-600 to-indigo-600 text-white">
              <div className="flex items-center space-x-2.5">
                <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center font-black">
                  <ShieldAlert className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-black text-sm">Admin Bo'limlari</h3>
                  <p className="text-[11px] text-purple-100">Boshqaruv menyusi</p>
                </div>
              </div>
              <button
                onClick={() => setIsCornerMenuOpen(false)}
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Menu Items List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {[
                { id: 'omni_view' as const, title: "1. Jonli Ekranlar (Omni-View)", desc: "Mijoz, kuryer va oshxona simulyatori", icon: "📱" },
                { id: 'orders_cms' as const, title: "2. Buyurtmalar Boshqaruvi", desc: "Barcha faol va yakunlangan buyurtmalar", icon: "📋", count: orders.length },
                { id: 'customers' as const, title: "3. Mijozlar Bazasi (CMS)", desc: "Mijozlar ro'yxati, J-Coins bonus va bloklash", icon: "👥", count: customers.length },
                { id: 'branches' as const, title: "4. Filiallar Boshqaruvi", desc: "Restoran filiallari, ish vaqti va holatlar", icon: "🏢", count: branches.length },
                { id: 'staff_cms' as const, title: "5. Xodimlar & Kuryerlar (CMS)", desc: "Oshpaz va kuryerlar login/parollari", icon: "🔑", count: staffAccounts.length },
                { id: 'menu_cms' as const, title: "6. Taomlar Menyusi & Rasmlar", desc: "Taomlar narxi, tavsifi va stop-list", icon: "🍔", count: products.length },
                { id: 'categories_cms' as const, title: "7. Kategoriyalar CMS", desc: "Lavash, burger, shaurma toifalari", icon: "🏷️", count: categories.length },
                { id: 'banners_cms' as const, title: "8. Bosh Bannerlar (Slider)", desc: "Aksiya va chegirma bannerlari", icon: "🎨", count: banners.length },
                { id: 'stories_cms' as const, title: "9. Stories Videolari & Rasmlar", desc: "Bosh sahifadagi 24 soatlik stories", icon: "📱", count: stories.length },
                { id: 'promos_cms' as const, title: "10. Promokodlar Generatori", desc: "Chegirma kodlari va vaucherlar", icon: "🏷️", count: promoCodes.length },
                { id: 'profit_forecast' as const, title: "11. Foydalar Prognozi", desc: "Daromad, xarajat va foyda tahlili", icon: "📈" },
                { id: 'settings_cms' as const, title: "12. Tizim & Biznes Sozlamalari", desc: "Yetkazish narxi, komissiya, J-Coins", icon: "⚙️" },
                { id: 'devops_console' as const, title: "13. DevOps & D1 SQL Console", desc: "Live SQL so'rovlar, admin paroli va backup", icon: "🛠️" },
                { id: 'audit_logs' as const, title: "14. Harakatlar Tarixi (Audit)", desc: "Xavfsizlik va boshqaruv audit loglari", icon: "📜", count: auditLogs.length },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setIsCornerMenuOpen(false);
                    setActiveTab(item.id);
                  }}
                  className={`w-full p-3 rounded-2xl text-left transition-all flex items-start space-x-3 ${
                    activeTab === item.id
                      ? 'bg-purple-50 dark:bg-purple-950/60 border border-purple-300 dark:border-purple-800 shadow-2xs'
                      : 'hover:bg-gray-50 dark:hover:bg-slate-800/80 border border-transparent'
                  }`}
                >
                  <span className="text-xl shrink-0 p-1.5 rounded-xl bg-gray-100 dark:bg-slate-800">{item.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h4 className="font-extrabold text-xs text-gray-900 dark:text-white truncate">{item.title}</h4>
                      {item.count !== undefined && (
                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-slate-300 ml-1 shrink-0">
                          {item.count}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5 line-clamp-1">{item.desc}</p>
                  </div>
                </button>
              ))}
            </div>

            {/* Quick Omni Screen Switcher in Drawer */}
            <div className="p-3 border-t border-gray-100 dark:border-slate-800 bg-purple-50/50 dark:bg-purple-950/20 space-y-2">
              <span className="text-[10px] uppercase tracking-wider font-extrabold text-purple-600 dark:text-purple-300 block">
                🔄 Ekran & Baza Almashtirish (Admin)
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsCornerMenuOpen(false);
                    setCurrentRole('courier');
                  }}
                  className="py-2 px-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black flex flex-col items-center justify-center shadow-xs transition-all active:scale-95"
                >
                  <Bike className="w-4 h-4 mb-0.5" />
                  <span>Kuryer</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCornerMenuOpen(false);
                    setCurrentRole('restaurant');
                  }}
                  className="py-2 px-1 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-black flex flex-col items-center justify-center shadow-xs transition-all active:scale-95"
                >
                  <ChefHat className="w-4 h-4 mb-0.5" />
                  <span>Restoran</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCornerMenuOpen(false);
                    setCurrentRole('customer');
                  }}
                  className="py-2 px-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black flex flex-col items-center justify-center shadow-xs transition-all active:scale-95"
                >
                  <User className="w-4 h-4 mb-0.5" />
                  <span>Mijoz</span>
                </button>
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-gray-100 dark:border-slate-800 bg-gray-50/50 dark:bg-slate-850">
              <button
                onClick={() => {
                  setIsCornerMenuOpen(false);
                  logoutToCustomer();
                }}
                className="w-full py-2.5 rounded-2xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Admin Tizimidan Chiqish</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
