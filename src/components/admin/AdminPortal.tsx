import React, { useEffect, useState } from 'react';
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
  Smartphone,
  Ticket,
  RefreshCw,
  Zap,
  Activity,
  Menu,
  X,
} from 'lucide-react';
import { useApp, CustomerData, generateStaffPassword } from '../../context/AppContext';
import { Product, PromoBanner, Story, Category, StaffAccount, Branch } from '../../types';
import { DevOpsConsole } from './DevOpsConsole';
import { AdminOrders } from './AdminOrders';
import { ModalLayer } from './ModalLayer';
import { AdminReport } from './AdminReport';
import { StaffToast, ConfirmDialog } from '../staff/StaffUi';
import type { CustomerPatch } from '../../context/AppContext';
import { useBackLayer } from '../../hooks/useBackStack';

// Every control in the admin panel is at least 44px tall and wide (checkboxes and radios keep their own size)
const ADMIN_TARGET_CSS =
  '.admin-root :is(button,select,a[href],input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=range]):not([type=file])){min-height:44px}.admin-root button{min-width:44px}.admin-root button:has(>svg:only-child){display:inline-flex;align-items:center;justify-content:center}';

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
    addCustomer,
    updateCustomer,
    deleteCustomer,
    bonusCustomerCoins,
    toggleCustomerBlock,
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
    appSettings,
    updateAppSettings,
    promoCodes,
    addPromoCode,
    deletePromoCode,
    togglePromoCodeStatus,
    generatePromoCode,
    auditLogs,
    activeBranchId,
    setActiveBranchId
  } = useApp();

  // If Admin is not authenticated yet, show the secure login screen
  const [adminLoginInput, setAdminLoginInput] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);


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

  const [activeTab, setActiveTab] = useState<AdminTab>('orders_cms');
  const [isCornerMenuOpen, setIsCornerMenuOpen] = useState(false);
  
  // Omni-View simulator role switcher
  const [omniRole, setOmniRole] = useState<'customer' | 'restaurant' | 'courier'>('customer');

  // Search states
  const [productSearch, setProductSearch] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [staffSearch, setStaffSearch] = useState('');
  const [auditRoleFilter, setAuditRoleFilter] = useState<'all' | 'customer' | 'restaurant' | 'courier' | 'admin'>('all');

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
  const [newStaffBranchId, setNewStaffBranchId] = useState('');
  const [newStaffPhone, setNewStaffPhone] = useState('+998 ');

  // Promo Code Modal
  const [isCreatingPromo, setIsCreatingPromo] = useState(false);
  const [promoType, setPromoType] = useState<'percentage' | 'fixed'>('percentage');
  const [promoValue, setPromoValue] = useState<number>(15);
  const promoPrefix = 'JANGOO';
  const [promoMinOrder, setPromoMinOrder] = useState<number>(40000);
  const [promoCustomCode, setPromoCustomCode] = useState<string>('');
  const [promoMaxUses, setPromoMaxUses] = useState<number>(500);

  // Editable Settings Local State
  const [localSettings, setLocalSettings] = useState(appSettings);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const editedSettings = React.useRef<Set<string>>(new Set());
  const markEdited = (key: string) => {
    editedSettings.current.add(key);
    setSettingsDirty(true);
  };
  useEffect(() => {
    if (!settingsDirty) setLocalSettings(appSettings);
  }, [appSettings, settingsDirty]);

  // Customer CMS States
  const [editingCustomer, setEditingCustomer] = useState<CustomerData | null>(null);
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);
  const [customerFormName, setCustomerFormName] = useState('');
  const [customerFormPhone, setCustomerFormPhone] = useState('+998 ');
  const [customerFormCoins, setCustomerFormCoins] = useState<number>(10000);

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

  const [auditVisible, setAuditVisible] = useState(30);
  const [isCreatingBanner, setIsCreatingBanner] = useState(false);
  const [isCreatingStory, setIsCreatingStory] = useState(false);
  useEffect(() => {
    if (!editingBanner) setIsCreatingBanner(false);
  }, [editingBanner]);
  useEffect(() => {
    if (!editingStory) setIsCreatingStory(false);
  }, [editingStory]);
  const [savedKind, setSavedKind] = useState<'success' | 'error'>('success');
  const showSaved = (msg: string, kind: 'success' | 'error' = 'success') => {
    setSavedKind(kind);
    setSavedMessage(msg);
    setTimeout(() => setSavedMessage(null), kind === 'error' ? 5000 : 3000);
  };

  // Date and time together, e.g. 26.12.2026 20:39
// Photos are scaled to at most 800px and re-encoded as a JPEG of about 150 KB: every customer downloads them
// with the menu. The last quality step is accepted up to the server limit.
const TARGET_IMAGE_CHARS = 200_000;
const MAX_IMAGE_CHARS = 1_300_000;
const compressImage = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, 800 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('canvas'));
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const q of [0.82, 0.7, 0.55, 0.4]) {
        const out = canvas.toDataURL('image/jpeg', q);
        if (out.length <= (q === 0.4 ? MAX_IMAGE_CHARS : TARGET_IMAGE_CHARS)) {
          resolve(out);
          return;
        }
      }
      reject(new Error('too-big'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('bad-image'));
    };
    img.src = url;
  });

// Server events come as codes and JSON: show them as short Uzbek lines, unknown ones as they are
const describeLog = (log: { actorName: string; action: string; details: string }) => {
  if (log.action === 'ORDER_CREATED' || log.action === 'ORDER_QUEUE_DISPATCH') {
    try {
      const d = JSON.parse(log.details) as { orderId?: string; total?: number };
      const sum = typeof d.total === 'number' ? ` · ${d.total.toLocaleString('ru-RU')} so'm` : '';
      return { actor: 'Tizim', action: 'Yangi buyurtma', text: d.orderId ? `#${d.orderId}${sum}` : '' };
    } catch {
      return { actor: 'Tizim', action: 'Yangi buyurtma', text: '' };
    }
  }
  return { actor: log.actorName === 'Cloudflare Queues Worker' ? 'Tizim' : log.actorName, action: log.action, text: log.details };
};

const formatLogTime = (ts: string, createdAt?: number | string) => {
  const d = new Date(createdAt ?? ts);
  if (Number.isNaN(d.getTime())) return ts;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// A form submit runs once at a time: the submit button is disabled while the request is in flight
  const [saving, setSaving] = useState(false);
  const guard = (fn: (e: React.FormEvent) => Promise<void> | void) => async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await fn(e);
    } finally {
      setSaving(false);
    }
  };

  // One ConfirmDialog for every delete / reset / clear in the panel
  const [confirmReq, setConfirmReq] = useState<{ title: string; message: string; label: string; resolve: (ok: boolean) => void } | null>(null);
  const askConfirm = (title: string, message: string, label = "O'chirish") =>
    new Promise<boolean>((resolve) => setConfirmReq({ title, message, label, resolve }));
  const confirmAnd = async (title: string, message: string, label: string, fn: () => Promise<{ ok: boolean }>, doneMsg: string) => {
    if (!(await askConfirm(title, message, label))) return;
    const r = await fn();
    if (r.ok) showSaved(doneMsg);
  };

  // A generated password stays on screen until the admin closes the window
  const [credsInfo, setCredsInfo] = useState<{ title: string; login?: string; pass: string } | null>(null);
  const copyCreds = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showSaved('Nusxalandi');
    } catch {
      showSaved("Nusxalab bo'lmadi: matnni qo'lda belgilang", 'error');
    }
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
  const handleGenerateStaffCredentials = (role: 'restaurant' | 'courier' = newStaffRole) => {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    setNewStaffLogin(role === 'restaurant' ? `rest_jangoo_${randomSuffix}` : `kuryer_${randomSuffix}`);
    setNewStaffPass(generateStaffPassword());
  };

  // Submit new Staff Account
  const handleSaveStaffAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffName.trim() || !newStaffLogin.trim() || !newStaffPass.trim()) {
      showSaved("Barcha maydonlarni to'ldiring", 'error');
      return;
    }

    if (newStaffRole === 'restaurant' && !newStaffBranchId) {
      showSaved('Filialni tanlang', 'error');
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
    if (!created.ok) { showSaved(created.error || "Saqlab bo'lmadi", 'error'); return; }

    setIsCreatingStaff(false);
    setNewStaffName('');
    setCredsInfo({ title: `"${createdName}" hisobi yaratildi`, login: newStaffLogin.trim().toLowerCase(), pass: newStaffPass.trim() });
  };

  // Universal File reader for images
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: 'product' | 'banner' | 'story') => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showSaved('Faqat rasm fayli tanlang', 'error');
      return;
    }
    let result: string;
    try {
      result = await compressImage(file);
    } catch (err) {
      showSaved(
        err instanceof Error && err.message === 'too-big'
          ? "Rasm juda katta, kichikroq rasm tanlang"
          : "Rasmni o'qib bo'lmadi. Boshqa rasm tanlang",
        'error',
      );
      return;
    }
    if (target === 'product') {
      setProductImagePreview(result);
      setEditingProduct(prev => (prev ? { ...prev, image: result } : prev));
    } else if (target === 'banner') {
      setBannerImagePreview(result);
      setEditingBanner(prev => (prev ? { ...prev, image: result } : prev));
    } else {
      setStoryImagePreview(result);
      setEditingStory(prev => (prev ? { ...prev, thumbnail: result } : prev));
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

  // Filter audit logs
  const filteredLogs = auditLogs.filter(l => {
    if (auditRoleFilter === 'all') return true;
    return l.role === auditRoleFilter;
  });

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;

    if (!editingProduct.titleUz.trim()) {
      showSaved('Taom nomini kiriting', 'error');
      return;
    }
    if (!editingProduct.image.trim()) {
      showSaved('Taom rasmini tanlang yoki havola kiriting', 'error');
      return;
    }
    if (!Number.isFinite(Number(editingProduct.price)) || Number(editingProduct.price) <= 0) {
      showSaved("Narx 0 dan katta bo'lishi kerak", 'error');
      return;
    }
    const result = isCreatingProduct ? await addProduct(editingProduct) : await updateProduct(editingProduct);
    if (!result.ok) {
      showSaved(result.error || "Saqlab bo'lmadi", 'error');
      return;
    }
    showSaved(isCreatingProduct ? "Yangi taom muvaffaqiyatli qo'shildi!" : "Taom ma'lumotlari va rasmi yangilandi!");
    setEditingProduct(null);
    setIsCreatingProduct(false);
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBanner) return;
    if (!editingBanner.titleUz.trim()) {
      showSaved('Banner sarlavhasini kiriting', 'error');
      return;
    }
    if (!editingBanner.image.trim()) {
      showSaved('Banner rasmini tanlang yoki havola kiriting', 'error');
      return;
    }
    const result = isCreatingBanner ? await addBanner({ ...editingBanner, titleRu: editingBanner.titleRu || editingBanner.titleUz }) : await updateBanner(editingBanner);
    if (!result.ok) {
      showSaved(result.error || "Saqlab bo'lmadi", 'error');
      return;
    }
    setIsCreatingBanner(false);
    setEditingBanner(null);
    showSaved("Bosh sahifa banneri va rasmi yangilandi!");
  };

  const handleSaveStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStory) return;
    if (!editingStory.titleUz.trim()) {
      showSaved('Hikoya nomini kiriting', 'error');
      return;
    }
    if (!editingStory.thumbnail.trim()) {
      showSaved('Hikoya rasmini tanlang yoki havola kiriting', 'error');
      return;
    }
    // a new story gets one slide made from its photo and title
    const storyToSave = isCreatingStory
      ? {
          ...editingStory,
          titleRu: editingStory.titleRu || editingStory.titleUz,
          slides: [
            {
              id: `slide-${Date.now()}`,
              titleUz: editingStory.titleUz,
              titleRu: editingStory.titleRu || editingStory.titleUz,
              subtitleUz: '',
              subtitleRu: '',
              image: editingStory.thumbnail,
              actionTextUz: '',
            },
          ],
        }
      : editingStory;
    const result = isCreatingStory ? await addStory(storyToSave) : await updateStory(editingStory);
    if (!result.ok) {
      showSaved(result.error || "Saqlab bo'lmadi", 'error');
      return;
    }
    setIsCreatingStory(false);
    setEditingStory(null);
    showSaved("Story hikoyasi va rasmlari yangilandi!");
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    if (!editingCategory.nameUz.trim()) {
      showSaved('Kategoriya nomini kiriting', 'error');
      return;
    }
    const result = isCreatingCategory ? await addCategory(editingCategory) : await updateCategory(editingCategory);
    if (!result.ok) {
      showSaved(result.error || "Saqlab bo'lmadi", 'error');
      return;
    }
    showSaved(isCreatingCategory ? "Yangi kategoriya qo'shildi!" : "Kategoriya yangilandi!");
    setEditingCategory(null);
  };

  // Customer Handlers
  const openCreateCustomer = () => {
    setCustomerFormName('');
    setCustomerFormPhone('+998 ');
    setCustomerFormCoins(10000);
    setIsCreatingCustomer(true);
    setEditingCustomer(null);
  };

  const openEditCustomer = (cust: CustomerData) => {
    setEditingCustomer(cust);
    setCustomerFormName(cust.name);
    setCustomerFormPhone(cust.phone);
    setCustomerFormCoins(cust.coins || 0);
    setIsCreatingCustomer(false);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerFormName.trim() || !customerFormPhone.trim()) {
      showSaved('Ism va telefon raqamini kiriting', 'error');
      return;
    }
    if (isCreatingCustomer) {
      const created = await addCustomer({
        name: customerFormName.trim(),
        phone: customerFormPhone.trim(),
        username: '',
        coins: Number(customerFormCoins) || 0,
        totalSpent: 0,
        ordersCount: 0,
        isBlocked: false,
      });
      if (!created.ok) { showSaved(created.error || "Saqlab bo'lmadi", 'error'); return; }
      showSaved("Yangi mijoz muvaffaqiyatli bazaga qo'shildi!");
      setIsCreatingCustomer(false);
    } else if (editingCustomer) {
      const patch: CustomerPatch = { id: editingCustomer.id };
      if (customerFormName.trim() !== editingCustomer.name) patch.name = customerFormName.trim();
      if (customerFormPhone.trim() !== editingCustomer.phone) patch.phone = customerFormPhone.trim();
      const delta = (Number(customerFormCoins) || 0) - (editingCustomer.coins || 0);
      if (delta !== 0) patch.coinsDelta = delta;
      if (Object.keys(patch).length === 1) {
        showSaved("O'zgarish yo'q");
        setEditingCustomer(null);
        return;
      }
      const updated = await updateCustomer(patch);
      if (!updated.ok) { showSaved(updated.error || "Saqlab bo'lmadi", 'error'); return; }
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
      showSaved('Filial nomi va manzilini kiriting', 'error');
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
      if (!created.ok) { showSaved(created.error || "Saqlab bo'lmadi", 'error'); return; }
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
      if (!updated.ok) { showSaved(updated.error || "Saqlab bo'lmadi", 'error'); return; }
      showSaved("Filial ma'lumotlari muvaffaqiyatli yangilandi!");
      setEditingBranch(null);
    }
  };

  // Staff Edit Handler
  const openEditStaff = (acc: StaffAccount) => {
    setEditingStaff({ ...acc, pass: '' });
  };

  const handleSaveStaffEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    if (editingStaff.role === 'restaurant' && !editingStaff.branchId) {
      showSaved('Oshxona xodimi uchun filialni tanlang', 'error');
      return;
    }
    const original = staffAccounts.find(a => a.id === editingStaff.id);
    const newPass = (editingStaff.pass || '').trim();
    const result = await updateStaffAccount({ ...(original || editingStaff), ...editingStaff, pass: newPass });
    if (!result.ok) {
      showSaved(result.error || "Saqlab bo'lmadi", 'error');
      return;
    }
    showSaved(`"${editingStaff.name}" ma'lumotlari muvaffaqiyatli yangilandi!`);
    setEditingStaff(null);
  };

  // Save Settings
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericKeys = [
      ['defaultDeliveryFee', 'Yetkazish narxi'],
      ['freeDeliveryThreshold', 'Bepul yetkazish chegarasi'],
      ['minOrderAmount', 'Minimal buyurtma summasi'],
      ['estimatedDeliveryMinutes', 'Yetkazish vaqti'],
      ['courierPayoutPerOrder', 'Kuryer haqi'],
      ['platformCommissionRate', 'Komissiya'],
      ['cashbackPercent', 'Keshbek'],
    ] as const;
    // Only the keys the admin actually edited are sent; the server keeps everything else as it is in the database
    const next: Record<string, unknown> = {};
    for (const key of editedSettings.current) {
      const entry = numericKeys.find(([k]) => k === key);
      const value = (localSettings as unknown as Record<string, unknown>)[key];
      if (!entry) {
        next[key] = value;
        continue;
      }
      const label = entry[1];
      const raw = String(value ?? '').trim();
      const n = Number(raw);
      if (raw === '' || !Number.isFinite(n) || n < 0) {
        showSaved(`"${label}" maydoniga 0 yoki undan katta son kiriting`, 'error');
        return;
      }
      if ((key === 'platformCommissionRate' || key === 'cashbackPercent') && n > 100) {
        showSaved(`"${label}" 100 dan oshmasligi kerak`, 'error');
        return;
      }
      if (key === 'estimatedDeliveryMinutes' && n < 1) {
        showSaved('Yetkazish vaqti kamida 1 daqiqa bo\'lishi kerak', 'error');
        return;
      }
      next[key] = n;
    }
    if (Object.keys(next).length === 0) {
      showSaved("O'zgarish yo'q");
      return;
    }
    const result = await updateAppSettings(next as unknown as Partial<typeof localSettings>);
    if (!result.ok) {
      showSaved(result.error || "Sozlamalarni saqlab bo'lmadi", 'error');
      return;
    }
    editedSettings.current.clear();
    setSettingsDirty(false);
    showSaved('Sozlamalar saqlandi');
  };

  // Create Promo Code
  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalCode = promoCustomCode.trim() 
      ? promoCustomCode.trim().toUpperCase() 
      : `${promoPrefix.trim().toUpperCase()}${promoType === 'percentage' ? promoValue : ''}_${Math.floor(100 + Math.random() * 900)}`;
    
    if (!Number.isFinite(promoValue) || promoValue <= 0 || (promoType === 'percentage' && promoValue > 100)) {
      showSaved(promoType === 'percentage' ? 'Foiz 1 dan 100 gacha bo\'lishi kerak' : "Chegirma summasi 0 dan katta bo'lishi kerak", 'error');
      return;
    }
    if (!Number.isFinite(promoMaxUses) || promoMaxUses < 1) {
      showSaved("Foydalanish soni kamida 1 bo'lishi kerak", 'error');
      return;
    }
    const created = await addPromoCode({
      id: `pr-${Date.now()}`,
      code: finalCode,
      discountType: promoType,
      discountValue: promoValue,
      minOrderAmount: promoMinOrder,
      maxUses: promoMaxUses,
      usedCount: 0,
      isActive: true,
      descriptionUz: `${promoType === 'percentage' ? `${promoValue}% chegirma` : `${promoValue.toLocaleString('ru-RU')} so'm chegirma vaucheri`}`,
      createdAt: new Date().toISOString().split('T')[0]
    });
    if (!created.ok) {
      showSaved(created.error || "Promokodni yaratib bo'lmadi", 'error');
      return;
    }

    setIsCreatingPromo(false);
    setPromoCustomCode('');
    showSaved(`"${finalCode}" promokodi yaratildi va ishga tushirildi!`);
  };

  useBackLayer(isCornerMenuOpen, () => {
    setIsCornerMenuOpen(false);
    return true;
  });

  const NAV_GROUPS: { title: string; items: { id: AdminTab; label: string }[] }[] = [
    {
      title: 'Kundalik',
      items: [
        { id: 'orders_cms', label: 'Buyurtmalar' },
        { id: 'customers', label: 'Mijozlar' },
        { id: 'profit_forecast', label: 'Hisobot' },
      ],
    },
    {
      title: 'Katalog',
      items: [
        { id: 'menu_cms', label: 'Taomlar' },
        { id: 'categories_cms', label: 'Kategoriyalar' },
        { id: 'banners_cms', label: 'Bannerlar' },
        { id: 'stories_cms', label: 'Hikoyalar' },
        { id: 'promos_cms', label: 'Promokodlar' },
      ],
    },
    {
      title: 'Boshqaruv',
      items: [
        { id: 'branches', label: 'Filiallar' },
        { id: 'staff_cms', label: 'Xodimlar' },
        { id: 'settings_cms', label: 'Sozlamalar' },
        { id: 'devops_console', label: 'Tizim' },
        { id: 'audit_logs', label: 'Harakatlar tarixi' },
        { id: 'omni_view', label: 'Jonli ekranlar' },
      ],
    },
  ];
  const sectionTitle = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeTab)?.label || 'Admin';

  // IF ADMIN IS NOT LOGGED IN, SHOW MODERN AUTH SCREEN
  if (!isAdminLoggedIn) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 font-sans text-gray-900 dark:text-slate-100 transition-colors duration-200">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-2xl bg-brand-700 hover:bg-brand-800 text-white flex items-center justify-center mx-auto shadow-lg shadow-brand-600/20">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-black tracking-tight text-gray-900 dark:text-white">JanGO admin</h2>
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
              <label htmlFor="fld-1" className="block text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Admin logini
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400 dark:text-slate-500">
                  <User className="w-4 h-4" />
                </div>
                <input id="fld-1"
                  type="text"
                  value={adminLoginInput}
                  onChange={(e) => setAdminLoginInput(e.target.value)}
                  placeholder="Admin login"
                  required
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-semibold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 focus:outline-hidden focus:border-brand-600 focus:ring-1 focus:ring-brand-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="fld-2" className="block text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Admin paroli
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400 dark:text-slate-500">
                  <KeyRound className="w-4 h-4" />
                </div>
                <input id="fld-2"
                  type={showAdminPass ? 'text' : 'password'}
                  value={adminPassInput}
                  onChange={(e) => setAdminPassInput(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-semibold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 focus:outline-hidden focus:border-brand-600 focus:ring-1 focus:ring-brand-600"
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
                className="w-full py-3.5 bg-brand-700 hover:bg-brand-800 active:scale-98 rounded-xl font-black text-sm text-white shadow-lg shadow-brand-600/25 transition-all"
              >
                Admin paneliga kirish
              </button>
            </div>

            <button
              type="button"
              onClick={logoutToCustomer}
              className="w-full py-2 text-xs font-bold text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-white transition-colors"
            >
              Mijoz portaliga qaytish
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-root pb-28 min-h-screen bg-slate-50 dark:bg-slate-950 text-gray-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      <style>{ADMIN_TARGET_CSS}</style>
      
      {/* 1. HEADER: one row (menu, section title, theme) */}
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-2 sticky top-0 z-30 border-b border-gray-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCornerMenuOpen(true)}
            aria-label="Bo'limlar"
            className="shrink-0 w-11 h-11 rounded-xl bg-brand-700 text-white flex items-center justify-center"
          >
            <Menu className="w-5 h-5" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-lg font-bold">{sectionTitle}</h1>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Kun rejimi' : 'Tun rejimi'}
            className="shrink-0 w-11 h-11 rounded-xl border border-gray-300 dark:border-slate-600 flex items-center justify-center text-gray-900 dark:text-slate-100"
          >
            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>
      </header>

      <StaffToast message={savedMessage} kind={savedKind} />

      {/* 3. ADMIN CONTENT AREA */}
      <div className="p-4 space-y-4 flex-1">

        {/* ============================================================== */}
        {/* TAB 1: OMNI-VIEW (JONLI EKRANLAR VA TO'G'RIDAN-TO'G'RI O'ZGARTIRISH) */}
        {/* ============================================================== */}
        {activeTab === 'omni_view' && (
          <div className="space-y-4">
            <div className="p-4 bg-brand-50 dark:bg-brand-950 border border-brand-200 dark:border-brand-800/60 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white flex items-center space-x-2">
                  <Smartphone className="w-5 h-5 text-brand-700 dark:text-brand-400" />
                  <span>Jonli ekranlar</span>
                </h3>
                <p className="text-xs text-gray-600 dark:text-slate-400 mt-1">
                  Mijoz, oshxona va kuryer ekranlarini shu yerdan boshqaring
                </p>
              </div>

              {/* Omni Role Switcher Chips */}
              <div className="flex p-1 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shrink-0">
                <button
                  onClick={() => setOmniRole('customer')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
                    omniRole === 'customer'
                      ? 'bg-brand-700 text-white shadow-xs'
                      : 'text-gray-600 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Mijoz</span>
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
                  <span>Oshxona</span>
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
                  <span>Kuryer</span>
                </button>
              </div>
            </div>

            {/* A. CUSTOMER SCREEN INSPECTOR */}
            {omniRole === 'customer' && (
              <div className="space-y-4">
                <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800">
                    <div>
                      <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">Mijoz ekrani: taomlar</h4>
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
                        className="p-3 bg-gray-50 dark:bg-slate-800/80 rounded-2xl border border-gray-200 dark:border-slate-700 flex items-center justify-between group hover:border-brand-400 transition-all"
                      >
                        <div className="flex items-center space-x-2.5 min-w-0">
                          <img src={prod.image} alt="" className="w-12 h-12 rounded-xl object-cover shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-gray-900 dark:text-white line-clamp-2 break-words">{prod.titleUz}</p>
                            <p className="text-xs font-black text-amber-600 dark:text-amber-400">{prod.price.toLocaleString('ru-RU')} so'm</p>
                          </div>
                        </div>

                        <div className="flex items-center space-x-1 shrink-0 ml-2">
                          <button
                            onClick={() => toggleProductStock(prod.id)}
                            className={`px-2 py-1 rounded-lg text-xs font-black ${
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
                            className="p-1 rounded-lg bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300 hover:bg-brand-700 hover:text-white transition-colors"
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
                <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800">
                    <div>
                      <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">Oshxona: buyurtmalar</h4>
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
                          <span className="text-xs font-black uppercase px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                            {order.status}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 dark:text-slate-300 font-medium">
                          {(order.items || []).map((i: any) => `${i.quantity || 1}x ${i.product?.titleUz || i.title || 'Taom'}`).join(', ')}
                        </p>
                        <div className="flex space-x-2 pt-1">
                          <button
                            onClick={() => updateOrderStatus(order.id, 'cooking')}
                            className="flex-1 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold"
                          >
                            Pishirish
                          </button>
                          <button
                            onClick={() => updateOrderStatus(order.id, 'ready')}
                            className="flex-1 py-1 bg-brand-700 hover:bg-brand-700 text-white rounded-xl text-xs font-bold"
                          >
                            Tayyor (Kuryerga)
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
                <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800">
                    <div>
                      <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">Kuryer ekrani: yetkazish</h4>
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
                            <span className="text-xs font-bold text-blue-700 dark:text-blue-300">{order.status}</span>
                          </div>
                          <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">Manzil: {order.address}</p>
                        </div>

                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => updateOrderStatus(order.id, 'completed')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs"
                          >
                            Yetkazildi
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
        {activeTab === 'orders_cms' && <AdminOrders />}

        {/* ============================================================== */}
        {/* TAB 3: PROMOKODLAR GENERATORI & SKILLARI */}
        {/* ============================================================== */}
        {activeTab === 'promos_cms' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 justify-end flex-wrap">
              <div className="flex space-x-2">
                <button
                  onClick={() => generatePromoCode('percentage', 20, 'OMAD')}
                  className="px-3 py-2 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border border-amber-300 text-xs font-bold rounded-xl flex items-center space-x-1"
                  title="20% lik tezkor kod yaratish"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  <span>Tezkor 20%</span>
                </button>

                <button
                  onClick={() => setIsCreatingPromo(true)}
                  className="shrink-0 min-h-[44px] px-4 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold flex items-center justify-center gap-1.5" aria-label="Promokod qo'shish"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Promokod qo'shish</span>
                </button>
              </div>
            </div>

            {/* Promo Codes List */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {promoCodes.map(promo => (
                <div 
                  key={promo.id} 
                  className={`p-4 rounded-2xl border transition-all shadow-2xs hover:shadow-md ${
                    promo.isActive 
                      ? 'bg-white dark:bg-slate-900 border-gray-100 dark:border-slate-800' 
                      : 'bg-red-50/30 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 opacity-75'
                  }`}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-brand-700 hover:bg-brand-800 text-white flex items-center justify-center font-black text-lg shadow-sm">
                        <Ticket className="w-6 h-6" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <h4 className="font-mono font-black text-sm text-gray-900 dark:text-white tracking-wide">
                            {promo.code}
                          </h4>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                            promo.isActive ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300' : 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                          }`}>
                            {promo.isActive ? 'Faol' : 'To\'xtatilgan'}
                          </span>
                        </div>

                        <p className="text-xs font-black text-emerald-700 dark:text-emerald-400 mt-1">
                          {promo.discountType === 'percentage' 
                            ? `Chegirma: -${promo.discountValue}%` 
                            : `Chegirma: -${promo.discountValue.toLocaleString('ru-RU')} so'm`}
                        </p>

                        <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                          Min. buyurtma: {promo.minOrderAmount.toLocaleString('ru-RU')} so'm | Ishlatildi: {promo.usedCount} marta
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={async () => {
                          try {
                          await navigator.clipboard.writeText(`JanGO yetkazish xizmatida maxsus promokod: ${promo.code}\nChegirma: ${promo.discountType === 'percentage' ? `${promo.discountValue}%` : `${promo.discountValue.toLocaleString('ru-RU')} so'm`}!\n${window.location.origin}`);
                          showSaved('Nusxalandi');
                          } catch {
                            showSaved("Nusxalab bo'lmadi", 'error');
                          }
                        }}
                        className="p-2 rounded-xl bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300 hover:bg-brand-700 hover:text-white transition-colors"
                        title="Nusxalash"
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
                        onClick={() => void confirmAnd('Promokod o\'chirilsinmi?', `${promo.code} butunlay o'chadi.`, "O'chirish", () => deletePromoCode(promo.id), "Promokod o'chirildi")}
                        aria-label={`${promo.code || ''}: o'chirish`}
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
        {activeTab === 'profit_forecast' && <AdminReport />}

        {/* ============================================================== */}
        {/* TAB 5: TIZIM VA BIZNES SOZLAMALARI (APP SETTINGS CMS) */}
        {/* ============================================================== */}
        {activeTab === 'settings_cms' && (
          <div className="space-y-4">
            <form onSubmit={guard(handleSaveSettings)} className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                {/* Default Delivery Fee */}
                <div>
                  <label htmlFor="fld-3" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Yetkazish narxi (so'm)
                  </label>
                  <input id="fld-3"
                    type="number"
                    value={localSettings.defaultDeliveryFee}
                    onChange={(e) => { markEdited('defaultDeliveryFee'); setLocalSettings({ ...localSettings, defaultDeliveryFee: e.target.value as unknown as number }); }}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  />
                </div>

                {/* Free Delivery Threshold */}
                <div>
                  <label htmlFor="fld-4" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Bepul yetkazish chegarasi (so'm)
                  </label>
                  <input id="fld-4"
                    type="number"
                    value={localSettings.freeDeliveryThreshold}
                    onChange={(e) => { markEdited('freeDeliveryThreshold'); setLocalSettings({ ...localSettings, freeDeliveryThreshold: e.target.value as unknown as number }); }}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  />
                </div>

                <div>
                  <label htmlFor="set-minOrderAmount" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Minimal buyurtma summasi (so'm)
                  </label>
                  <input
                    id="set-minOrderAmount"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={localSettings.minOrderAmount}
                    onChange={(e) => { markEdited('minOrderAmount'); setLocalSettings({ ...localSettings, minOrderAmount: e.target.value as unknown as number }); }}
                    className="w-full min-h-[44px] bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 text-base text-gray-900 dark:text-white"
                  />
                </div>

                <div>
                  <label htmlFor="set-estimatedDeliveryMinutes" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Yetkazish vaqti (daqiqa)
                  </label>
                  <input
                    id="set-estimatedDeliveryMinutes"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={localSettings.estimatedDeliveryMinutes}
                    onChange={(e) => { markEdited('estimatedDeliveryMinutes'); setLocalSettings({ ...localSettings, estimatedDeliveryMinutes: e.target.value as unknown as number }); }}
                    className="w-full min-h-[44px] bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 text-base text-gray-900 dark:text-white"
                  />
                </div>

                {/* Courier Payout per Order */}
                <div>
                  <label htmlFor="fld-5" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Kuryer haqi (bir buyurtma uchun)
                  </label>
                  <input id="fld-5"
                    type="number"
                    value={localSettings.courierPayoutPerOrder}
                    onChange={(e) => { markEdited('courierPayoutPerOrder'); setLocalSettings({ ...localSettings, courierPayoutPerOrder: e.target.value as unknown as number }); }}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  />
                </div>

                {/* Platform Commission Rate */}
                <div>
                  <label htmlFor="fld-6" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Komissiya (%)
                  </label>
                  <input id="fld-6"
                    type="number"
                    value={localSettings.platformCommissionRate}
                    onChange={(e) => { markEdited('platformCommissionRate'); setLocalSettings({ ...localSettings, platformCommissionRate: e.target.value as unknown as number }); }}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  />
                </div>

                {/* Cashback Percent */}
                <div>
                  <label htmlFor="fld-7" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Keshbek foizi
                  </label>
                  <input id="fld-7"
                    type="number"
                    value={localSettings.cashbackPercent}
                    onChange={(e) => { markEdited('cashbackPercent'); setLocalSettings({ ...localSettings, cashbackPercent: e.target.value as unknown as number }); }}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  />
                </div>

                {/* Shrift / Font Family Tanlovi */}
                <div>
                  <label htmlFor="fld-9" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Shrift
                  </label>
                  <select id="fld-9"
                    value={localSettings.fontFamily || 'Plus Jakarta Sans'}
                    onChange={(e) => { markEdited('fontFamily'); setLocalSettings({ ...localSettings, fontFamily: e.target.value }); }}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  >
                    <option value="Plus Jakarta Sans">Plus Jakarta Sans (standart)</option>
                    <option value="Inter">Inter (Aniq va zamonaviy UI)</option>
                    <option value="Poppins">Poppins (Dumaloq va yorqin)</option>
                    <option value="Outfit">Outfit (Minimalist va toza)</option>
                    <option value="Rubik">Rubik (Yumshoq burchaklar)</option>
                  </select>
                </div>

                {/* Asosiy Brend Rangi */}
                <div>
                  <label htmlFor="fld-10" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Asosiy rang
                  </label>
                  <div className="flex items-center space-x-2">
                    <input id="fld-10"
                      type="color"
                      value={localSettings.accentColor || '#10b981'}
                      onChange={(e) => { markEdited('accentColor'); setLocalSettings({ ...localSettings, accentColor: e.target.value }); }}
                      className="w-10 h-9 rounded-xl border border-gray-200 dark:border-slate-700 cursor-pointer p-0.5 bg-transparent"
                    />
                    <input
                      type="text"
                      value={localSettings.accentColor || '#10b981'}
                      onChange={(e) => { markEdited('accentColor'); setLocalSettings({ ...localSettings, accentColor: e.target.value }); }}
                      className="flex-1 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                      placeholder="#10b981"
                    />
                  </div>
                </div>

                {/* Support Phone */}
                <div>
                  <label htmlFor="fld-11" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Yordam telefoni
                  </label>
                  <input id="fld-11"
                    type="text"
                    value={localSettings.supportPhone || '+998 (71) 200-88-00'}
                    onChange={(e) => { markEdited('supportPhone'); setLocalSettings({ ...localSettings, supportPhone: e.target.value }); }}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  />
                </div>

                {/* Support Telegram */}
                <div>
                  <label htmlFor="fld-12" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Yordam Telegram manzili
                  </label>
                  <input id="fld-12"
                    type="text"
                    value={localSettings.supportTelegram || '@Jangoo_Tezkor_bot'}
                    onChange={(e) => { markEdited('supportTelegram'); setLocalSettings({ ...localSettings, supportTelegram: e.target.value }); }}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  />
                </div>

                {/* Support Address */}
                <div className="col-span-1 sm:col-span-2">
                  <label htmlFor="fld-13" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Manzil
                  </label>
                  <input id="fld-13"
                    type="text"
                    value={localSettings.supportAddressUz || "Buvayda tumani, Yangiqo'rg'on shaharchasi, Mustaqillik shoh ko'chasi, 1-uy"}
                    onChange={(e) => { markEdited('supportAddressUz'); setLocalSettings({ ...localSettings, supportAddressUz: e.target.value }); }}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  />
                </div>

                {/* Support Working Hours */}
                <div className="col-span-1 sm:col-span-2">
                  <label htmlFor="fld-14" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Ish vaqti
                  </label>
                  <input id="fld-14"
                    type="text"
                    value={localSettings.supportWorkingHours || '24/7 (Har kuni tunu-kun)'}
                    onChange={(e) => { markEdited('supportWorkingHours'); setLocalSettings({ ...localSettings, supportWorkingHours: e.target.value }); }}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex justify-end">
                <button
                  type="submit" disabled={saving}
                  className="px-6 py-3 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-black text-xs shadow-lg shadow-brand-600/20 active:scale-95 transition-all"
                >
                  Barcha Sozlamalarni Saqlash                 </button>
              </div>
            </form>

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
            {/* Role Filter Chips */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all' as const, label: 'Barchasi' },
                { id: 'customer' as const, label: 'Mijozlar' },
                { id: 'restaurant' as const, label: 'Restoranlar' },
                { id: 'courier' as const, label: 'Kuryerlar' },
                { id: 'admin' as const, label: 'Admin' },
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => {
                    setAuditRoleFilter(f.id);
                    setAuditVisible(30);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all ${
                    auditRoleFilter === f.id
                      ? 'bg-brand-700 text-white font-black shadow-xs'
                      : 'bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Logs List */}
            <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs space-y-3">
              {filteredLogs.length === 0 && (
                <p className="text-sm text-gray-700 dark:text-slate-300 py-6 text-center">Yozuvlar yo'q</p>
              )}
              {filteredLogs.slice(0, auditVisible).map(log => (
                <div 
                  key={log.id} 
                  className="p-3 rounded-xl bg-gray-50 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 flex flex-col min-[400px]:flex-row items-start justify-between gap-2 text-sm"
                >
                  <div className="flex items-start space-x-3 min-w-0">
                    <span className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 font-bold ${
                      log.role === 'customer' ? 'bg-emerald-100 text-emerald-800' :
                      log.role === 'restaurant' ? 'bg-amber-100 text-amber-800' :
                      log.role === 'courier' ? 'bg-blue-100 text-blue-800' :
                      'bg-brand-100 text-brand-800'
                    }`}>
                      {log.role === 'customer' ? <User className="w-4 h-4" aria-hidden="true" /> :
                       log.role === 'restaurant' ? <ChefHat className="w-4 h-4" aria-hidden="true" /> :
                       log.role === 'courier' ? <Bike className="w-4 h-4" aria-hidden="true" /> :
                       log.role === 'admin' ? <ShieldAlert className="w-4 h-4" aria-hidden="true" /> :
                       <Activity className="w-4 h-4" aria-hidden="true" />}
                    </span>

                    <div>
                      <div className="flex flex-wrap items-center gap-x-2">
                        <span className="font-extrabold text-gray-900 dark:text-white">{describeLog(log).actor}</span>
                        <span className="font-black text-xs text-brand-700 dark:text-brand-400">{describeLog(log).action}</span>
                      </div>
                      <p className="text-gray-700 dark:text-slate-300 mt-0.5 break-words">{describeLog(log).text}</p>
                    </div>
                  </div>

                  <span className="text-xs text-gray-600 dark:text-slate-400 shrink-0 text-right">
                    {formatLogTime(log.timestamp, (log as { createdAt?: number | string }).createdAt)}
                  </span>
                </div>
              ))}
              {filteredLogs.length > auditVisible && (
                <button
                  type="button"
                  onClick={() => setAuditVisible(v => v + 30)}
                  className="w-full min-h-[44px] rounded-xl border border-gray-300 dark:border-slate-600 text-sm font-bold"
                >
                  Yana ko'rsatish ({filteredLogs.length - auditVisible})
                </button>
              )}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 7: XODIMLAR & KIRISH HUQUQLARI (STAFF CREDENTIALS CMS) */}
        {/* ============================================================== */}
        {activeTab === 'staff_cms' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <input
                  type="text"
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                  placeholder="Ism yoki login"
                  className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-600 text-base text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-slate-400"
                />
                <Search className="w-4 h-4 text-gray-400 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
              <button
                onClick={() => {
                  handleGenerateStaffCredentials();
                  setIsCreatingStaff(true);
                }}
                className="shrink-0 min-h-[44px] px-4 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold flex items-center justify-center gap-1.5" aria-label="Xodim qo'shish"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Qo'shish</span>
              </button>
            </div>

            {/* Staff Search & Role Filter */}
            <div className="flex gap-2">

              <div className="flex space-x-1.5 shrink-0">
                {[
                  { id: 'all', label: 'Barchasi', icon: '' },
                  { id: 'courier', label: 'Kuryerlar', icon: '' },
                  { id: 'restaurant', label: 'Oshxona', icon: '' },
                ].map(filterTab => (
                  <button
                    key={filterTab.id}
                    type="button"
                    onClick={() => setStaffFilterRole(filterTab.id as any)}
                    className={`px-3 py-2 rounded-2xl text-xs font-bold transition-all flex items-center space-x-1 ${
                      staffFilterRole === filterTab.id
                        ? 'bg-brand-700 text-white shadow-xs'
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
                    className={`p-4 rounded-2xl border transition-all shadow-2xs hover:shadow-md ${
                      acc.isActive 
                        ? 'bg-white dark:bg-slate-900 border-gray-100 dark:border-slate-800' 
                        : 'bg-red-50/30 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 opacity-75'
                    }`}
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black shrink-0 ${
                          isRest ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800' : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800'
                        }`}>
                          {(acc.role as string) === 'admin' ? <ShieldAlert className="w-6 h-6" /> : isRest ? <ChefHat className="w-6 h-6" /> : <Bike className="w-6 h-6" />}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-extrabold text-base text-gray-900 dark:text-white break-words">{acc.name}</h4>
                            <span className={`text-xs font-black px-2 py-0.5 rounded-full uppercase ${
                              isRest ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300' : 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                            }`}>
                              {(acc.role as string) === 'admin' ? 'Admin' : isRest ? 'Oshxona' : 'Kuryer'}
                            </span>
                            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                              acc.isActive ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300' : 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                            }`}>
                              {acc.isActive ? 'Faol' : 'Bloklangan'}
                            </span>
                          </div>

                          {isRest && acc.branchName && (
                            <p className="text-xs text-gray-600 dark:text-slate-400 font-semibold mt-1">
                              Filial: <span className="text-amber-700 dark:text-amber-400">{acc.branchName}</span>
                            </p>
                          )}

                          <div className="flex items-center space-x-3 mt-2 text-xs">
                            <div className="p-1.5 px-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-mono text-xs">
                              <span className="text-gray-500 dark:text-slate-400">Login: </span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-black">{acc.login}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      {(acc.role as string) !== "admin" && (
<div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => openEditStaff(acc)}
                          className="p-2 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-brand-100 dark:hover:bg-brand-950 text-gray-600 dark:text-slate-300 hover:text-brand-700 text-xs font-bold transition-colors"
                          title="Ma'lumotlarni tahrirlash"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={async () => {
                            if (!(await askConfirm('Yangi parol berilsinmi?', `"${acc.name}" eski paroli bekor bo'ladi va hisobdan chiqariladi.`, 'Yangi parol'))) return;
                            const result = await resetStaffPassword(acc.id);
                            if (result.ok) setCredsInfo({ title: `"${acc.name}" uchun yangi parol`, login: acc.login, pass: String(result.data?.pass || '') });
                            else showSaved(result.error || 'Parolni almashtirib bo\'lmadi', 'error');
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
                          onClick={() => void confirmAnd('Xodim o\'chirilsinmi?', `"${acc.name}" hisobi butunlay o'chadi.`, "O'chirish", () => deleteStaffAccount(acc.id), "Xodim o'chirildi")}
                          aria-label={`${acc.name || ''}: o'chirish`}
                        className="p-2 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-gray-400 dark:text-slate-400 hover:text-red-600 transition-colors"
                          title="O'chirish"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
)}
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
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Taom qidirish"
                className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-600 text-base text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-slate-400"
              />
              <Search className="w-4 h-4 text-gray-400 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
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
                    price: 0,
                    image: '',
                    inStock: true
                  };
                  setEditingProduct(newP);
                  setProductImagePreview('');
                  setIsCreatingProduct(true);
                }}
                className="shrink-0 min-h-[44px] px-4 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold flex items-center justify-center gap-1.5" aria-label="Taom qo'shish"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Qo'shish</span>
              </button>
            </div>

            {/* Live Search */}

            {/* Products List */}
            <div className="space-y-2.5">
              {filteredProducts.map(prod => (
                <div key={prod.id} className="p-3 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs flex flex-col gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={prod.image}
                      alt={prod.titleUz}
                      className="w-16 h-16 rounded-2xl object-cover shrink-0 bg-gray-50 dark:bg-slate-800 border border-gray-100 dark:border-slate-800"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-extrabold text-base text-gray-900 dark:text-white break-words">{prod.titleUz}</h4>
                        <span className="text-xs text-brand-700 dark:text-brand-300 font-bold uppercase bg-brand-50 dark:bg-brand-950/50 px-2 py-0.5 rounded-full">{prod.categoryId}</span>
                      </div>
                      <p className="text-sm text-gray-600 dark:text-slate-400 line-clamp-2 mt-0.5">{prod.descriptionUz}</p>
                      <div className="flex items-center space-x-2 mt-1">
                        <span className="text-xs font-black text-emerald-700 dark:text-emerald-400">{prod.price.toLocaleString('ru-RU')} so'm</span>
                        {prod.oldPrice && (
                          <span className="text-xs text-gray-400 dark:text-slate-500 line-through">{prod.oldPrice.toLocaleString('ru-RU')} so'm</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setEditingProduct({ ...prod });
                        setProductImagePreview(prod.image);
                        setIsCreatingProduct(false);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-brand-50 dark:bg-brand-950/50 hover:bg-brand-700 text-brand-700 dark:text-brand-300 hover:text-white text-xs font-bold flex items-center space-x-1 transition-all"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Tahrirlash</span>
                    </button>
                    <button
                      onClick={() => void confirmAnd('Taom o\'chirilsinmi?', `"${prod.titleUz}" menyudan o'chadi.`, "O'chirish", () => deleteProduct(prod.id), "Taom o'chirildi")}
                      aria-label={`${prod.titleUz || ''}: o'chirish`}
                        className="w-11 h-11 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-gray-400 dark:text-slate-400 hover:text-red-600 flex items-center justify-center transition-colors"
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
            <div className="flex items-center gap-2 justify-end flex-wrap">
              <button
                onClick={() => {
                  setEditingCategory({
                    id: `cat-${Date.now()}`,
                    nameUz: '',
                    nameRu: '',
                    icon: '',
                    badge: ''
                  });
                  setIsCreatingCategory(true);
                }}
                className="shrink-0 min-h-[44px] px-4 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold flex items-center justify-center gap-1.5" aria-label="Kategoriya qo'shish"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Kategoriya qo'shish</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {categories.map(cat => (
                <div key={cat.id} className="p-3.5 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs hover:shadow-md transition-all flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-3">
                  <div className="flex items-center space-x-3 min-w-0">
                    <span className="shrink-0 text-2xl w-12 h-12 rounded-2xl bg-gray-50 dark:bg-slate-800 flex items-center justify-center border border-gray-100 dark:border-slate-750">
                      {cat.icon}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">{cat.nameUz}</h4>
                        {cat.badge && (
                          <span className="text-xs font-black px-1.5 py-0.2 bg-amber-400 text-amber-950 rounded-full">
                            {cat.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-slate-400">RU: {cat.nameRu} (ID: {cat.id})</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => {
                        setEditingCategory({ ...cat });
                        setIsCreatingCategory(false);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-brand-700 hover:text-white text-gray-700 dark:text-slate-200 text-xs font-bold transition-colors"
                    >
                      Tahrirlash
                    </button>
                    <button
                      onClick={() => {
                        const used = products.filter(pr => pr.categoryId === cat.id).length;
                        if (used > 0) { showSaved(`Bu kategoriyada ${used} ta taom bor. Avval taomlarni ko'chiring yoki o'chiring`, 'error'); return; }
                        void confirmAnd('Kategoriya o\'chirilsinmi?', `"${cat.nameUz}" o'chadi.`, "O'chirish", () => deleteCategory(cat.id), "Kategoriya o'chirildi");
                      }}
                      aria-label={`${cat.nameUz || ''}: o'chirish`}
                        className="w-11 h-11 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-gray-400 hover:text-red-600 transition-colors flex items-center justify-center"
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
            <div className="flex items-center gap-2 justify-end flex-wrap">
              <button
                onClick={() => {
                  const newB: PromoBanner = {
                    id: `b-${Date.now()}`,
                    titleUz: '',
                    titleRu: '',
                    subtitleUz: '',
                    subtitleRu: '',
                    image: '',
                    badgeUz: '',
                    badgeRu: '',
                    tagColor: 'bg-emerald-600',
                    buttonTextUz: '',
                    buttonTextRu: ''
                  };
                  setIsCreatingBanner(true); // a draft: the record is created only on "Saqlash"
                  setEditingBanner(newB);
                  setBannerImagePreview('');
                }}
                className="shrink-0 min-h-[44px] px-4 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold flex items-center justify-center gap-1.5" aria-label="Banner qo'shish"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Banner qo'shish</span>
              </button>
            </div>

            <div className="space-y-3">
              {banners.map(banner => (
                <div key={banner.id} className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs hover:shadow-md space-y-3 transition-all">
                  <div className="flex flex-col gap-3">
                    <div className="flex space-x-3 truncate">
                      <img
                        src={banner.image}
                        alt=""
                        className="w-24 h-16 rounded-2xl object-cover border border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-800 shrink-0"
                      />
                      <div className="truncate">
                        <span className="text-xs font-black px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 uppercase">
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
                        className="px-3 py-1.5 rounded-xl bg-brand-50 dark:bg-brand-950/50 hover:bg-brand-700 text-brand-700 dark:text-brand-300 hover:text-white text-xs font-bold flex items-center space-x-1 transition-colors"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Tahrirlash</span>
                      </button>
                      <button
                        onClick={() => void confirmAnd('Banner o\'chirilsinmi?', 'Banner butunlay o\'chadi.', "O'chirish", () => deleteBanner(banner.id), "Banner o'chirildi")}
                        aria-label={`${banner.titleUz || ''}: o'chirish`}
                        className="w-11 h-11 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-gray-400 dark:text-slate-400 hover:text-red-600 flex items-center justify-center transition-colors"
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
            <div className="flex items-center gap-2 justify-end flex-wrap">
              <button
                onClick={() => {
                  const newS: Story = {
                    id: `s-${Date.now()}`,
                    titleUz: '',
                    titleRu: '',
                    thumbnail: '',
                    slides: []
                  };
                  setIsCreatingStory(true);
                  setEditingStory(newS);
                  setStoryImagePreview('');
                }}
                className="shrink-0 min-h-[44px] px-4 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold flex items-center justify-center gap-1.5" aria-label="Hikoya qo'shish"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Hikoya qo'shish</span>
              </button>
            </div>

            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
              {stories.map(story => (
                <div key={story.id} className="p-3.5 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs hover:shadow-md flex flex-col justify-between space-y-2 transition-all">
                  <div className="flex items-center space-x-2.5 truncate">
                    <img
                      src={story.thumbnail}
                      alt=""
                      className="w-14 h-14 rounded-2xl object-cover border border-brand-200 dark:border-brand-800 bg-gray-50 dark:bg-slate-800 shrink-0"
                    />
                    <div className="truncate">
                      <h4 className="font-extrabold text-sm text-gray-900 dark:text-white truncate">{story.titleUz}</h4>
                      <span className="text-xs text-gray-500 dark:text-slate-400 font-semibold">{story.slides.length} ta slayd</span>
                    </div>
                  </div>

                  <div className="flex space-x-1.5 pt-2 border-t border-gray-100 dark:border-slate-800">
                    <button
                      onClick={() => {
                        setEditingStory({ ...story });
                        setStoryImagePreview(story.thumbnail);
                      }}
                      className="flex-1 py-1.5 bg-brand-50 dark:bg-brand-950/50 hover:bg-brand-700 text-brand-700 dark:text-brand-300 hover:text-white rounded-xl text-xs font-bold transition-colors"
                    >
                      Tahrirlash
                    </button>
                    <button
                      onClick={() => void confirmAnd('Hikoya o\'chirilsinmi?', 'Hikoya butunlay o\'chadi.', "O'chirish", () => deleteStory(story.id), "Hikoya o'chirildi")}
                      aria-label={`${story.titleUz || ''}: o'chirish`}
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
            <div className="flex items-center gap-2 justify-end flex-wrap">
              <button
                onClick={openCreateBranch}
                className="shrink-0 min-h-[44px] px-4 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold flex items-center justify-center gap-1.5" aria-label="Filial qo'shish"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Filial qo'shish</span>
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
                    className={`p-4 rounded-2xl border transition-all shadow-2xs hover:shadow-md ${
                      isPending 
                        ? 'bg-amber-50/70 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 ring-2 ring-amber-400/20' 
                        : isBlocked
                        ? 'bg-red-50/70 dark:bg-red-950/40 border-red-300 dark:border-red-900'
                        : 'bg-white dark:bg-slate-900 border-gray-100 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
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
                            <span className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                              isActive ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800' :
                              isPending ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 animate-pulse motion-reduce:animate-none' :
                              'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800'
                            }`}>
                              {isActive ? 'Ruxsat berilgan' :
                               isPending ? 'Ruxsat kutilmoqda' : 'Bloklangan'}
                            </span>
                            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300">
                              {branch.rating || 4.9}
                            </span>
                            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${branch.isOpen ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300' : 'bg-gray-200 dark:bg-slate-700 text-gray-600 dark:text-slate-400'}`}>
                              {branch.isOpen ? 'Hozir Ochiq' : 'Hozir Yopiq'}
                            </span>
                          </div>

                          <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">{branch.addressUz}</p>
                          
                          <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-gray-600 dark:text-slate-400 font-semibold">
                            <span>{branch.phone}</span>
                            <span>{branch.managerName}</span>
                            <span>{branch.workHours}</span>
                          </div>
                        </div>
                      </div>

                      {/* Dostup va Boshqaruv tugmalari */}
                      <div className="flex items-center space-x-1.5 shrink-0 self-end sm:self-center">
                        <button
                          onClick={() => openEditBranch(branch)}
                          className="px-3 py-2 rounded-xl bg-brand-50 dark:bg-brand-950/50 hover:bg-brand-100 dark:hover:bg-brand-900/60 text-brand-700 dark:text-brand-300 text-xs font-bold flex items-center space-x-1 border border-brand-200 dark:border-brand-800 transition-colors shadow-2xs"
                          title="Filialni tahrirlash"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Tahrirlash</span>
                        </button>

                        {isPending && (
                          <button
                            onClick={() => approveBranch(branch.id)}
                            className="px-3.5 py-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-black text-xs flex items-center space-x-1 shadow-md shadow-emerald-600/20 active:scale-95"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Ruxsat berish</span>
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
                            className="px-3.5 py-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-black text-xs flex items-center space-x-1 shadow-md shadow-emerald-600/20"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            <span>Qayta yoqish</span>
                          </button>
                        )}

                        <button
                          onClick={() => void confirmAnd('Filial o\'chirilsinmi?', `"${branch.nameUz}" o'chadi.`, "O'chirish", () => deleteBranch(branch.id), "Filial o'chirildi")}
                          aria-label={`${branch.nameUz || ''}: o'chirish`}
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
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Ism yoki telefon"
                className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-600 text-base text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-slate-400"
              />
              <Search className="w-4 h-4 text-gray-400 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            </div>
              <button
                onClick={openCreateCustomer}
                className="shrink-0 min-h-[44px] px-4 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold flex items-center justify-center gap-1.5" aria-label="Mijoz qo'shish"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Qo'shish</span>
              </button>
            </div>


            <div className="space-y-3">
              {filteredCustomers.map(customer => (
                <div key={customer.id} className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xs hover:shadow-md transition-all">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    
                    {/* User profile & contact */}
                    <div className="flex items-center space-x-3">
                      <div className="w-12 h-12 rounded-2xl bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300 flex items-center justify-center font-black text-base shrink-0 border border-brand-200 dark:border-brand-800">
                        {customer.name ? customer.name[0] : 'U'}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">{customer.name}</h4>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${customer.isBlocked ? 'bg-red-50 dark:bg-red-950/60 text-red-600 border border-red-200' : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 border border-emerald-200'}`}>
                            {customer.isBlocked ? 'Bloklangan' : 'Faol'}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5 font-medium">{customer.phone}</p>
                        
                        <div className="flex items-center space-x-3 mt-1.5 text-xs">
                          <span className="px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-black text-xs border border-amber-200 dark:border-amber-900">
                            {(customer.coins || 0).toLocaleString('ru-RU')} J-Coins
                          </span>
                          <span className="text-gray-400 dark:text-slate-500 text-xs">
                            {customer.ordersCount || 0} buyurtma &bull; {(customer.totalSpent || 0).toLocaleString('ru-RU')} so'm
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Quick Bonus & Action buttons */}
                    <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-center">
                      {/* Quick Bonus Buttons */}
                      <span className="text-xs text-gray-400 dark:text-slate-500 font-bold hidden md:inline">Bonus:</span>
                      <button
                        onClick={() => {
                          void bonusCustomerCoins(customer.id, 5000).then(r => {
                            if (r.ok) showSaved(`"${customer.name}" ga +5,000 J-Coins taqdim etildi!`);
                          });
                        }}
                        className="px-2 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-black transition-colors"
                        title="+5,000 J-Coins bonus berish"
                      >
                        +5k                       </button>

                      <button
                        onClick={() => {
                          void bonusCustomerCoins(customer.id, 10000).then(r => {
                            if (r.ok) showSaved(`"${customer.name}" ga +10,000 J-Coins taqdim etildi!`);
                          });
                        }}
                        className="px-2 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-black transition-colors"
                        title="+10,000 J-Coins bonus berish"
                      >
                        +10k                       </button>

                      <button
                        onClick={() => {
                          void bonusCustomerCoins(customer.id, 25000).then(r => {
                            if (r.ok) showSaved(`"${customer.name}" ga +25,000 J-Coins taqdim etildi!`);
                          });
                        }}
                        className="px-2 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-black transition-colors"
                        title="+25,000 J-Coins bonus berish"
                      >
                        +25k                       </button>

                      <button
                        onClick={() =>
                          void (customer.isBlocked
                            ? confirmAnd('Blokdan chiqarilsinmi?', `${customer.name} yana buyurtma bera oladi.`, 'Ochish', () => toggleCustomerBlock(customer.id, false), 'Mijoz blokdan chiqarildi')
                            : confirmAnd('Mijoz bloklansinmi?', `${customer.name} (${customer.phone}) yangi buyurtma bera olmaydi. Hozirgi buyurtmasi davom etadi.`, 'Bloklash', () => toggleCustomerBlock(customer.id, true), 'Mijoz bloklandi'))
                        }
                        className="min-h-[44px] px-3 rounded-xl border border-gray-200 dark:border-slate-700 text-gray-800 dark:text-slate-200 text-xs font-bold"
                      >
                        {customer.isBlocked ? 'Blokdan chiqarish' : 'Bloklash'}
                      </button>

                      {/* Edit Customer */}
                      <button
                        onClick={() => openEditCustomer(customer)}
                        className="p-2 rounded-xl bg-brand-50 dark:bg-brand-950/50 hover:bg-brand-700 text-brand-700 dark:text-brand-300 hover:text-white text-xs font-bold transition-colors border border-brand-200 dark:border-brand-800"
                        title="Mijozni tahrirlash"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>


                      {/* Delete Customer */}
                      <button
                        onClick={() => void confirmAnd('Mijoz o\'chirilsinmi?', `"${customer.name}" o'chadi.`, "O'chirish", () => deleteCustomer(customer.id), "Mijoz o'chirildi")}
                        aria-label={`${customer.name || ''}: o'chirish`}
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
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true" aria-label={isCreatingProduct ? 'Yangi taom' : 'Taomni tahrirlash'}>
          <ModalLayer onClose={() => { setEditingProduct(null); setIsCreatingProduct(false); }} busy={saving} />
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 max-h-[90vh] overflow-y-auto animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">
              {isCreatingProduct ? "Yangi taom" : "Taomni tahrirlash"}
            </h3>

            <form onSubmit={guard(handleSaveProduct)} className="space-y-3.5">
              <div>
                <p className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Taom rasmi
                </p>
                {productImagePreview && (
                  <div className="relative mb-2 rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-700 h-36 bg-gray-50 dark:bg-slate-800 flex items-center justify-center">
                    <img src={productImagePreview} alt="" className="w-full h-full object-cover" />
                  </div>
                )}
                
                <div className="flex items-center space-x-2">
                  <label className="flex-1 cursor-pointer py-2.5 px-3 rounded-xl bg-brand-50 dark:bg-brand-950/50 hover:bg-brand-100 dark:hover:bg-brand-900/50 border border-brand-200 dark:border-brand-800 text-brand-700 dark:text-brand-300 text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors shadow-2xs">
                    <Upload className="w-4 h-4" />
                    <span>Rasm yuklash</span>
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
                  placeholder="yoki rasm havolasi" aria-label="Rasm havolasi"
                  className="mt-2 w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 min-h-[44px] text-base text-gray-800 dark:text-white focus:outline-hidden"
                />
              </div>

              <div>
                <label htmlFor="fld-15" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">Nomi</label>
                <input id="fld-15"
                  type="text"
                  value={editingProduct.titleUz}
                  onChange={(e) => setEditingProduct({ ...editingProduct, titleUz: e.target.value })}
                  required
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fld-ru-title" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">Nomi (ruscha, ixtiyoriy)</label>
                <input id="fld-ru-title"
                  type="text"
                  value={editingProduct.titleRu}
                  onChange={(e) => setEditingProduct({ ...editingProduct, titleRu: e.target.value })}
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fld-16" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">Narxi (so'mda)</label>
                <input id="fld-16"
                  type="number"
                  value={editingProduct.price || ''}
                  placeholder="0"
                  onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fld-17" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">Kategoriya</label>
                <select id="fld-17"
                  value={editingProduct.categoryId}
                  onChange={(e) => setEditingProduct({ ...editingProduct, categoryId: e.target.value })}
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                >
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>{c.nameUz}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="fld-18" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">Tavsif</label>
                <textarea id="fld-18"
                  value={editingProduct.descriptionUz}
                  onChange={(e) => setEditingProduct({ ...editingProduct, descriptionUz: e.target.value })}
                  rows={2}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button" disabled={saving}
                  onClick={() => setEditingProduct(null)}
                  className="flex-1 min-h-[44px] rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-sm font-bold hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit" disabled={saving}
                  className="flex-1 min-h-[44px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold shadow-lg shadow-brand-600/20 active:scale-95"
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
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true" aria-label={isCreatingBanner ? 'Yangi banner' : 'Banner'}>
          <ModalLayer onClose={() => setEditingBanner(null)} busy={saving} />
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 max-h-[90vh] overflow-y-auto animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">Banner</h3>

            <form onSubmit={guard(handleSaveBanner)} className="space-y-3.5">
              <div>
                <p className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Banner rasmi
                </p>
                {bannerImagePreview && (
                  <div className="relative mb-2 rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-700 h-36 bg-gray-50 dark:bg-slate-800 flex items-center justify-center">
                    <img src={bannerImagePreview} alt="" className="w-full h-full object-cover" />
                  </div>
                )}

                <label className="cursor-pointer py-2.5 px-3 rounded-xl bg-brand-50 dark:bg-brand-950/50 hover:bg-brand-100 dark:hover:bg-brand-900/50 border border-brand-200 dark:border-brand-800 text-brand-700 dark:text-brand-300 text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors shadow-2xs">
                  <Upload className="w-4 h-4" />
                  <span>Rasm yuklash</span>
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
                  placeholder="yoki rasm havolasi" aria-label="Rasm havolasi"
                  className="mt-2 w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              <div>
                <label htmlFor="fld-19" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">Sarlavha (O'zbekcha)</label>
                <input id="fld-19"
                  type="text"
                  value={editingBanner.titleUz}
                  onChange={(e) => setEditingBanner({ ...editingBanner, titleUz: e.target.value })}
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fld-20" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">Kichik matn (Subtitle)</label>
                <input id="fld-20"
                  type="text"
                  value={editingBanner.subtitleUz}
                  onChange={(e) => setEditingBanner({ ...editingBanner, subtitleUz: e.target.value })}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button" disabled={saving}
                  onClick={() => setEditingBanner(null)}
                  className="flex-1 min-h-[44px] rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-sm font-bold hover:bg-gray-200"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit" disabled={saving}
                  className="flex-1 min-h-[44px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold shadow-lg shadow-brand-600/20 active:scale-95"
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
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true" aria-label={isCreatingStory ? 'Yangi hikoya' : 'Hikoya'}>
          <ModalLayer onClose={() => setEditingStory(null)} busy={saving} />
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 max-h-[90vh] overflow-y-auto animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">Hikoya</h3>

            <form onSubmit={guard(handleSaveStory)} className="space-y-3.5">
              <div>
                <p className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Hikoya rasmi
                </p>
                {storyImagePreview && (
                  <div className="relative mb-2 rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-700 h-32 bg-gray-50 dark:bg-slate-800 flex items-center justify-center">
                    <img src={storyImagePreview} alt="" className="w-full h-full object-cover" />
                  </div>
                )}

                <label className="cursor-pointer py-2.5 px-3 rounded-xl bg-brand-50 dark:bg-brand-950/50 hover:bg-brand-100 dark:hover:bg-brand-900/50 border border-brand-200 dark:border-brand-800 text-brand-700 dark:text-brand-300 text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors shadow-2xs">
                  <Upload className="w-4 h-4" />
                  <span>Rasm yuklash</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileUpload(e, 'story')}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label htmlFor="fld-21" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">Hikoya nomi</label>
                <input id="fld-21"
                  type="text"
                  value={editingStory.titleUz}
                  onChange={(e) => setEditingStory({ ...editingStory, titleUz: e.target.value })}
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button" disabled={saving}
                  onClick={() => setEditingStory(null)}
                  className="flex-1 min-h-[44px] rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-sm font-bold hover:bg-gray-200"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit" disabled={saving}
                  className="flex-1 min-h-[44px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold shadow-lg shadow-brand-600/20 active:scale-95"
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
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true" aria-label={isCreatingCategory ? 'Yangi kategoriya' : 'Kategoriyani tahrirlash'}>
          <ModalLayer onClose={() => setEditingCategory(null)} busy={saving} />
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">
              {isCreatingCategory ? "Yangi kategoriya" : "Kategoriyani tahrirlash"}
            </h3>

            <form onSubmit={guard(handleSaveCategory)} className="space-y-3.5">
              <div>
                <label htmlFor="fld-22" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Belgi (bitta emoji)
                </label>
                <input id="fld-22"
                  type="text"
                  value={editingCategory.icon}
                  onChange={(e) => setEditingCategory({ ...editingCategory, icon: e.target.value })}
                  placeholder="Bitta emoji"
                  required
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-base font-bold text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              <div>
                <label htmlFor="fld-23" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Nomi (O'zbekcha)
                </label>
                <input id="fld-23"
                  type="text"
                  value={editingCategory.nameUz}
                  onChange={(e) => setEditingCategory({ ...editingCategory, nameUz: e.target.value })}
                  placeholder="Masalan: Lavash"
                  required
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fld-24" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Nomi (Ruscha)
                </label>
                <input id="fld-24"
                  type="text"
                  value={editingCategory.nameRu}
                  onChange={(e) => setEditingCategory({ ...editingCategory, nameRu: e.target.value })}
                  placeholder="Masalan: Лаваш"
                  required
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fld-25" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Nishon (ixtiyoriy)
                </label>
                <input id="fld-25"
                  type="text"
                  value={editingCategory.badge || ''}
                  onChange={(e) => setEditingCategory({ ...editingCategory, badge: e.target.value })}
                  placeholder="Masalan: Hit"
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button" disabled={saving}
                  onClick={() => setEditingCategory(null)}
                  className="flex-1 min-h-[44px] rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-sm font-bold hover:bg-gray-200"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit" disabled={saving}
                  className="flex-1 min-h-[44px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold shadow-lg shadow-brand-600/20 active:scale-95"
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
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true" aria-label={'Yangi xodim'}>
          <ModalLayer onClose={() => setIsCreatingStaff(false)} busy={saving} />
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">
              Yangi xodim
            </h3>

            <form onSubmit={guard(handleSaveStaffAccount)} className="space-y-3.5">
              
              {/* Role Selection */}
              <div>
                <p className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">Lavozim</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNewStaffRole('restaurant');
                      handleGenerateStaffCredentials('restaurant');
                    }}
                    className={`py-2.5 px-3 rounded-2xl text-xs font-black flex items-center justify-center space-x-1.5 border transition-all ${
                      newStaffRole === 'restaurant'
                        ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800 ring-2 ring-amber-400/20'
                        : 'bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700'
                    }`}
                  >
                    <ChefHat className="w-4 h-4" />
                    <span>Oshxona</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewStaffRole('courier');
                      handleGenerateStaffCredentials('courier');
                    }}
                    className={`py-2.5 px-3 rounded-2xl text-xs font-black flex items-center justify-center space-x-1.5 border transition-all ${
                      newStaffRole === 'courier'
                        ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-800 ring-2 ring-blue-400/20'
                        : 'bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700'
                    }`}
                  >
                    <Bike className="w-4 h-4" />
                    <span>Kuryer</span>
                  </button>
                </div>
              </div>

              {/* Name */}
              <div>
                <label htmlFor="fld-26" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Ism
                </label>
                <input id="fld-26"
                  type="text"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  placeholder={newStaffRole === 'restaurant' ? 'Masalan: Buvayda Markaz Oshxonasi' : 'Masalan: Kuryer Rustam'}
                  required
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              {/* Branch Selector if restaurant */}
              {newStaffRole === 'restaurant' && (
                <div>
                  <label htmlFor="fld-27" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Filial
                  </label>
                  <select id="fld-27"
                    value={newStaffBranchId}
                    onChange={(e) => setNewStaffBranchId(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  >
                    <option value="">Filialni tanlang</option>
                    {branches.map(b => (
                      <option key={b.id} value={b.id}>{b.nameUz}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Phone */}
              <div>
                <label htmlFor="fld-28" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Telefon
                </label>
                <input id="fld-28"
                  type="text"
                  value={newStaffPhone}
                  onChange={(e) => setNewStaffPhone(e.target.value)}
                  placeholder="+998 (90) 123-45-67"
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              {/* Generated Login & Password */}
              <div className="p-3.5 bg-gray-50 dark:bg-slate-800/80 rounded-2xl border border-gray-200 dark:border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-brand-700 dark:text-brand-300">Kirish ma'lumotlari</span>
                  <button
                    type="button"
                    onClick={() => handleGenerateStaffCredentials()}
                    className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline flex items-center space-x-1"
                  >
                    <span>Qayta yaratish</span>
                  </button>
                </div>

                <div>
                  <label htmlFor="fld-29" className="block text-xs text-gray-500 dark:text-slate-400 mb-0.5 font-bold">Login</label>
                  <input id="fld-29"
                    type="text"
                    value={newStaffLogin}
                    onChange={(e) => setNewStaffLogin(e.target.value)}
                    required
                    className="w-full bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-xl px-3 min-h-[44px] text-base text-emerald-700 dark:text-emerald-400 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label htmlFor="fld-30" className="block text-xs text-gray-500 dark:text-slate-400 mb-0.5 font-bold">Parol</label>
                  <input id="fld-30"
                    type="text"
                    value={newStaffPass}
                    onChange={(e) => setNewStaffPass(e.target.value)}
                    required
                    className="w-full bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-xl px-3 min-h-[44px] text-base text-amber-700 dark:text-amber-400 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button" disabled={saving}
                  onClick={() => setIsCreatingStaff(false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-sm font-bold hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit" disabled={saving}
                  className="flex-1 min-h-[44px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold shadow-lg shadow-brand-600/20 active:scale-95"
                >
                  Yaratish
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: CREATE CUSTOM PROMO CODE MODAL */}
      {isCreatingPromo && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true" aria-label={'Yangi promokod'}>
          <ModalLayer onClose={() => setIsCreatingPromo(false)} busy={saving} />
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">
              Yangi promokod
            </h3>

            <form onSubmit={guard(handleCreatePromo)} className="space-y-3.5">
              <div>
                <p className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">Chegirma turi</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => { setPromoType('percentage'); setPromoValue(15); }}
                    className={`py-2 rounded-xl text-xs font-black border ${
                      promoType === 'percentage'
                        ? 'bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300 border-brand-300'
                        : 'bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-400 border-gray-200'
                    }`}
                  >
                    Foiz (%)
                  </button>
                  <button
                    type="button"
                    onClick={() => { setPromoType('fixed'); setPromoValue(15000); }}
                    className={`py-2 rounded-xl text-xs font-black border ${
                      promoType === 'fixed'
                        ? 'bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300 border-brand-300'
                        : 'bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-400 border-gray-200'
                    }`}
                  >
                    Summa (so'm)
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="fld-31" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Chegirma Miqdori ({promoType === 'percentage' ? '%' : "so'm"})
                </label>
                <input id="fld-31"
                  type="number"
                  value={promoValue}
                  onChange={(e) => setPromoValue(Number(e.target.value))}
                  required
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fld-32" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Promokod nomi (bo'sh qoldirsangiz o'zi yaratiladi)
                </label>
                <input id="fld-32"
                  type="text"
                  value={promoCustomCode}
                  onChange={(e) => setPromoCustomCode(e.target.value.toUpperCase())}
                  placeholder="Masalan: NAVROZ2026"
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white uppercase"
                />
              </div>

              <div>
                <label htmlFor="fld-33" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Minimal buyurtma summasi (so'm)
                </label>
                <input id="fld-33"
                  type="number"
                  value={promoMinOrder}
                  onChange={(e) => setPromoMinOrder(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="promo-max" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Necha marta ishlatiladi
                </label>
                <input
                  id="promo-max"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={promoMaxUses}
                  onChange={(e) => setPromoMaxUses(Number(e.target.value))}
                  className="w-full min-h-[44px] bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 text-base text-gray-900 dark:text-white"
                />
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button" disabled={saving}
                  onClick={() => setIsCreatingPromo(false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-sm font-bold hover:bg-gray-200"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit" disabled={saving}
                  className="flex-1 min-h-[44px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold shadow-lg shadow-brand-600/20 active:scale-95"
                >
                  Yaratish
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 7: CREATE / EDIT CUSTOMER MODAL */}
      {(isCreatingCustomer || editingCustomer) && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true" aria-label={isCreatingCustomer ? 'Yangi mijoz' : 'Mijozni tahrirlash'}>
          <ModalLayer onClose={() => { setIsCreatingCustomer(false); setEditingCustomer(null); }} busy={saving} />
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 max-h-[90vh] overflow-y-auto animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">
              {isCreatingCustomer ? "Yangi mijoz" : "Mijozni tahrirlash"}
            </h3>

            <form onSubmit={guard(handleSaveCustomer)} className="space-y-3.5">
              <div>
                <label htmlFor="fld-34" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Ism
                </label>
                <input id="fld-34"
                  type="text"
                  value={customerFormName}
                  onChange={(e) => setCustomerFormName(e.target.value)}
                  placeholder="Masalan: Azizbek Rahimov"
                  required
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fld-35" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Telefon
                </label>
                <input id="fld-35"
                  type="text"
                  value={customerFormPhone}
                  onChange={(e) => setCustomerFormPhone(e.target.value)}
                  placeholder="+998 (90) 123-45-67"
                  required
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fx-1" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  J-Coin balansi
                </label>
                <input id="fx-1"
                  type="number"
                  value={customerFormCoins}
                  onChange={(e) => setCustomerFormCoins(Number(e.target.value))}
                  placeholder="10000"
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button" disabled={saving}
                  onClick={() => {
                    setIsCreatingCustomer(false);
                    setEditingCustomer(null);
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-sm font-bold hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit" disabled={saving}
                  className="flex-1 min-h-[44px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold shadow-lg shadow-brand-600/20 active:scale-95"
                >
                  {isCreatingCustomer ? "Qo'shish" : "Saqlash"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 8: CREATE / EDIT BRANCH MODAL */}
      {(isCreatingBranch || editingBranch) && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true" aria-label={isCreatingBranch ? 'Yangi filial' : 'Filialni tahrirlash'}>
          <ModalLayer onClose={() => { setIsCreatingBranch(false); setEditingBranch(null); }} busy={saving} />
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 max-h-[90vh] overflow-y-auto animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">
              {isCreatingBranch ? "Yangi filial" : "Filialni tahrirlash"}
            </h3>

            <form onSubmit={guard(handleSaveBranch)} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="fx-2" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Nomi
                  </label>
                  <input id="fx-2"
                    type="text"
                    value={branchFormNameUz}
                    onChange={(e) => setBranchFormNameUz(e.target.value)}
                    placeholder="Masalan: Buvayda Markaz Filiali"
                    required
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  />
                </div>

                <div>
                  <label htmlFor="fx-3" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Nomi (ruscha)
                  </label>
                  <input id="fx-3"
                    type="text"
                    value={branchFormNameRu}
                    onChange={(e) => setBranchFormNameRu(e.target.value)}
                    placeholder="Филиал Бувайда Центр"
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="fx-4" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Manzil
                </label>
                <input id="fx-4"
                  type="text"
                  value={branchFormAddressUz}
                  onChange={(e) => setBranchFormAddressUz(e.target.value)}
                  placeholder="Buvayda tumani, Yangiqo'rg'on shoh ko'chasi, 12"
                  required
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fx-5" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Manzil (ruscha)
                </label>
                <input id="fx-5"
                  type="text"
                  value={branchFormAddressRu}
                  onChange={(e) => setBranchFormAddressRu(e.target.value)}
                  placeholder="Бувайдинский район, Янгикурган, ул. Мустакиллик, 12"
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="fx-6" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Telefon
                  </label>
                  <input id="fx-6"
                    type="text"
                    value={branchFormPhone}
                    onChange={(e) => setBranchFormPhone(e.target.value)}
                    placeholder="+998 (71) 200-88-00"
                    required
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  />
                </div>

                <div>
                  <label htmlFor="fx-7" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Mas'ul shaxs
                  </label>
                  <input id="fx-7"
                    type="text"
                    value={branchFormManager}
                    onChange={(e) => setBranchFormManager(e.target.value)}
                    placeholder="Masalan: Sardor Rahimov"
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="fx-8" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Ish vaqti
                  </label>
                  <input id="fx-8"
                    type="text"
                    value={branchFormHours}
                    onChange={(e) => setBranchFormHours(e.target.value)}
                    placeholder="09:00 - 02:00"
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  />
                </div>

                <div>
                  <label htmlFor="fx-9" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Holati
                  </label>
                  <select id="fx-9"
                    value={branchFormStatus}
                    onChange={(e) => setBranchFormStatus(e.target.value as any)}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  >
                    <option value="active">Faol (Ruxsat berilgan)</option>
                    <option value="pending">Kutilmoqda</option>
                    <option value="blocked">Bloklangan</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="fx-10" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Reyting
                  </label>
                  <input id="fx-10"
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={branchFormRating}
                    onChange={(e) => setBranchFormRating(Number(e.target.value))}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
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
                  Filial ochiq, buyurtma qabul qiladi
                </label>
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button" disabled={saving}
                  onClick={() => {
                    setIsCreatingBranch(false);
                    setEditingBranch(null);
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-sm font-bold hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit" disabled={saving}
                  className="flex-1 min-h-[44px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold shadow-lg shadow-brand-600/20 active:scale-95"
                >
                  {isCreatingBranch ? "Yaratish" : "Saqlash"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 9: EDIT STAFF ACCOUNT MODAL */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true" aria-label={'Xodimni tahrirlash'}>
          <ModalLayer onClose={() => setEditingStaff(null)} busy={saving} />
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 max-h-[90vh] overflow-y-auto animate-scaleUp">
            <h3 className="font-black text-base text-gray-900 dark:text-white mb-3">
              Xodimni tahrirlash
            </h3>

            <form onSubmit={guard(handleSaveStaffEdit)} className="space-y-3.5">
              <div>
                <label htmlFor="fx-11" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Ism
                </label>
                <input id="fx-11"
                  type="text"
                  value={editingStaff.name}
                  onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })}
                  required
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fx-12" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Roli
                </label>
                <select id="fx-12"
                  value={editingStaff.role}
                  onChange={(e) => setEditingStaff({ ...editingStaff, role: e.target.value as any })}
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                >
                  <option value="courier">Kuryer</option>
                  <option value="restaurant">Oshxona</option>
                </select>
              </div>

              <div>
                <label htmlFor="fx-13" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Login
                </label>
                <input id="fx-13"
                  type="text"
                  value={editingStaff.login}
                  onChange={(e) => setEditingStaff({ ...editingStaff, login: e.target.value })}
                  required
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fx-14" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Parol
                </label>
                <input id="fx-14"
                  type="text"
                  value={editingStaff.pass}
                  placeholder="Bo'sh qoldirsangiz o'zgarmaydi"
                  autoComplete="new-password"
                  onChange={(e) => setEditingStaff({ ...editingStaff, pass: e.target.value })}
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fx-15" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                  Telefon
                </label>
                <input id="fx-15"
                  type="text"
                  value={editingStaff.phone || ''}
                  onChange={(e) => setEditingStaff({ ...editingStaff, phone: e.target.value })}
                  placeholder="+998 (90) 123-45-67"
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                />
              </div>

              {editingStaff.role === 'restaurant' && (
                <div>
                  <label htmlFor="fx-16" className="block text-sm font-semibold text-gray-800 dark:text-slate-200 mb-1">
                    Filial
                  </label>
                  <select id="fx-16"
                    value={editingStaff.branchId || ''}
                    onChange={(e) => {
                      const selB = branches.find(b => b.id === e.target.value);
                      setEditingStaff({
                        ...editingStaff,
                        branchId: e.target.value,
                        branchName: selB ? selB.nameUz : undefined
                      });
                    }}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 min-h-[44px] text-base text-gray-900 dark:text-white"
                  >
                    <option value="">Filialni tanlang</option>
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
                  className="w-4 h-4 text-brand-700 rounded-sm border-gray-300"
                />
                <label htmlFor="staffActiveCheck" className="text-xs font-bold text-gray-700 dark:text-slate-300 cursor-pointer">
                  Hisob faol (tizimga kirishga ruxsat bor)
                </label>
              </div>

              <div className="pt-2 flex space-x-2">
                <button
                  type="button" disabled={saving}
                  onClick={() => setEditingStaff(null)}
                  className="flex-1 min-h-[44px] rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-sm font-bold hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit" disabled={saving}
                  className="flex-1 min-h-[44px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold shadow-lg shadow-brand-600/20 active:scale-95"
                >
                  Saqlash
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmReq !== null}
        title={confirmReq?.title || ''}
        message={confirmReq?.message || ''}
        confirmLabel={confirmReq?.label || 'Ha'}
        danger
        onConfirm={() => {
          confirmReq?.resolve(true);
          setConfirmReq(null);
          return true;
        }}
        onClose={() => {
          confirmReq?.resolve(false);
          setConfirmReq(null);
        }}
      />

      {credsInfo && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={credsInfo.title}>
          <ModalLayer onClose={() => setCredsInfo(null)} />
          <div className="w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-2xl border border-gray-200 dark:border-slate-700 p-5 space-y-3">
            <h3 className="text-lg font-bold">{credsInfo.title}</h3>
            <p className="text-sm text-gray-700 dark:text-slate-300">Parol faqat hozir ko'rinadi. Oynani yopsangiz, u yo'qoladi va qayta ko'rsatilmaydi. Avval nusxalang.</p>
            {credsInfo.login && (
              <p className="text-sm">Login: <span className="font-mono font-bold">{credsInfo.login}</span></p>
            )}
            <p className="text-sm">Parol: <span className="font-mono font-bold break-all">{credsInfo.pass}</span></p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => void copyCreds(`Login: ${credsInfo.login || ''}\nParol: ${credsInfo.pass}`)}
                className="flex-1 min-h-[44px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold"
              >
                Nusxalash
              </button>
              <button
                type="button"
                onClick={() => setCredsInfo(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-gray-300 dark:border-slate-600 text-sm font-bold"
              >
                Yopish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. DRAWER: three short groups */}
      {isCornerMenuOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex" role="dialog" aria-modal="true" aria-label="Bo'limlar">
          <div className="relative z-10 w-full max-w-xs bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 h-full shadow-2xl border-r border-gray-200 dark:border-slate-800 flex flex-col">
            <div className="px-4 py-3 border-b border-gray-200 dark:border-slate-800 flex items-center gap-3">
              <div className="w-10 h-10 shrink-0 rounded-xl bg-brand-700 text-white flex items-center justify-center">
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="min-w-0 flex-1 truncate text-lg font-bold">JanGO Admin</h2>
              <button
                type="button"
                onClick={() => setIsCornerMenuOpen(false)}
                aria-label="Menyuni yopish"
                className="shrink-0 w-11 h-11 rounded-xl flex items-center justify-center text-gray-700 dark:text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-4" aria-label="Bo'limlar">
              {NAV_GROUPS.map((group) => (
                <div key={group.title}>
                  <p className="px-3 pb-1 text-sm font-semibold text-gray-600 dark:text-slate-400">{group.title}</p>
                  <div className="space-y-1">
                    {group.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={activeTab === item.id ? 'page' : undefined}
                        onClick={() => {
                          setIsCornerMenuOpen(false);
                          setActiveTab(item.id);
                        }}
                        className={`w-full min-h-[48px] px-3 rounded-xl text-left text-base font-semibold flex items-center ${
                          activeTab === item.id
                            ? 'bg-brand-50 dark:bg-brand-950 text-brand-800 dark:text-brand-200 border border-brand-700'
                            : 'border border-transparent hover:bg-gray-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              <div>
                <p className="px-3 pb-1 text-sm font-semibold text-gray-600 dark:text-slate-400">Ekranni almashtirish</p>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { role: 'courier', label: 'Kuryer', Icon: Bike },
                    { role: 'restaurant', label: 'Oshxona', Icon: ChefHat },
                    { role: 'customer', label: 'Mijoz', Icon: User },
                  ] as const).map(({ role, label, Icon }) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => {
                        setIsCornerMenuOpen(false);
                        setCurrentRole(role);
                      }}
                      className="min-h-[56px] rounded-xl border border-gray-300 dark:border-slate-600 text-sm font-semibold flex flex-col items-center justify-center gap-1"
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

            </nav>

            <div className="p-3 border-t border-gray-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setIsCornerMenuOpen(false);
                  logoutToCustomer();
                }}
                className="w-full min-h-[48px] rounded-xl border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 text-base font-semibold flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                Chiqish
              </button>
            </div>
          </div>
          <button type="button" aria-label="Yopish" className="flex-1 cursor-default" onClick={() => setIsCornerMenuOpen(false)} />
        </div>
      )}

    </div>
  );
};
