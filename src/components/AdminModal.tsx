import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Database,
  Lock,
  Mail,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ShoppingBag,
  Package,
  Plus,
  Edit3,
  LogOut,
  Upload,
  Image as ImageIcon,
  Power,
  KeyRound,
  Search,
  ArrowLeft,
  Trash2,
  Tags,
  Users,
  Shield,
} from 'lucide-react';
import { CATEGORIES } from '../data/categories';
import type { CategoryId, CategoryInfo, Product, ProductVariant } from '../types/catalog';
import { formatCurrency } from '../utils/whatsapp';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCatalogUpdated: () => void;
}

type AdminTab = 'orders' | 'products' | 'categories' | 'users';
type OrderStatus = 'novo' | 'separado' | 'entregue' | 'cancelado';
type AdminRole = 'admin' | 'operador';

interface AdminCategory extends CategoryInfo {
  sortOrder: number;
  active: boolean;
  productCount: number;
}

interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: AdminRole;
  active: boolean;
  createdAt: string;
}

interface AdminOrderItem {
  id?: number;
  productId: string;
  productCode: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  unitPrice: number;
  fragrance?: string | null;
  color?: string | null;
  quantity: number;
  subtotal: number;
}

interface AdminOrder {
  id: number;
  orderCode: string;
  customerName: string;
  condoName: string;
  houseOrApt: string;
  phone: string;
  addressRef: string;
  paymentMethod: 'pix' | 'cartao' | 'dinheiro';
  observations: string;
  subtotal: number;
  shippingFee: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
  items: AdminOrderItem[];
}

interface AdminProduct extends Product {
  active: boolean;
}

interface AdminStatusResponse {
  envConfigured: boolean;
  hasAdminAccount: boolean;
  dbConfigured: boolean;
  dbConnected: boolean;
  dbErrorSummary: string | null;
}

const ORDER_STATUS_META: Record<OrderStatus, { label: string; badge: string }> = {
  novo: { label: 'Novo', badge: 'bg-amber-100 text-amber-900 border-amber-200' },
  separado: { label: 'Separado', badge: 'bg-sky-100 text-sky-900 border-sky-200' },
  entregue: { label: 'Entregue', badge: 'bg-emerald-100 text-emerald-900 border-emerald-200' },
  cancelado: { label: 'Cancelado', badge: 'bg-rose-100 text-rose-900 border-rose-200' },
};

const PAYMENT_LABELS: Record<string, string> = {
  pix: 'Pix',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
};

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo selecionado não é uma imagem válida.'));
      img.onload = () => {
        const maxDim = 900;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Erro ao processar imagem.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(outputMime, 0.85);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const AdminModal: React.FC<AdminModalProps> = ({ isOpen, onClose, onCatalogUpdated }) => {
  // Token mantido exclusivamente em memória de estado React (nunca em localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [adminRole, setAdminRole] = useState<AdminRole>('admin');
  const [statusInfo, setStatusInfo] = useState<AdminStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  // Auth form state
  const [emailInput, setEmailInput] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('orders');

  // Orders state
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [ordersSource, setOrdersSource] = useState<'mysql' | 'local'>('local');
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'todos'>('todos');
  const [orderSearch, setOrderSearch] = useState('');

  // Manual Order ("Baixa manual") state
  const [showManualOrderForm, setShowManualOrderForm] = useState(false);
  const [manualCustomerName, setManualCustomerName] = useState('');
  const [manualCondoName, setManualCondoName] = useState('');
  const [manualHouseOrApt, setManualHouseOrApt] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualPaymentMethod, setManualPaymentMethod] = useState<'pix' | 'cartao' | 'dinheiro'>('pix');
  const [manualShippingFee, setManualShippingFee] = useState<number>(10);
  const [manualStatus, setManualStatus] = useState<OrderStatus>('entregue');
  const [manualObs, setManualObs] = useState('');
  const [manualItems, setManualItems] = useState<
    Array<{ productId: string; variantId: string; quantity: number }>
  >([]);
  const [manualOrderError, setManualOrderError] = useState<string | null>(null);
  const [manualOrderSubmitting, setManualOrderSubmitting] = useState(false);

  // Products state
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [productsSource, setProductsSource] = useState<'mysql' | 'local'>('local');
  const [productsLoading, setProductsLoading] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [productStockFilter, setProductStockFilter] = useState<'todos' | 'ativos' | 'pausados'>('todos');
  const [togglingProductId, setTogglingProductId] = useState<string | null>(null);

  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [fragrancesText, setFragrancesText] = useState('');
  const [colorsText, setColorsText] = useState('');
  const [isCreatingProduct, setIsCreatingProduct] = useState(false);
  const [productSaveLoading, setProductSaveLoading] = useState(false);
  const [productFormError, setProductFormError] = useState<string | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Categories state
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [categoriesSource, setCategoriesSource] = useState<'mysql' | 'local'>('local');
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [editingCategory, setEditingCategory] = useState<AdminCategory | null>(null);
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [categorySaveLoading, setCategorySaveLoading] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [togglingCategoryId, setTogglingCategoryId] = useState<string | null>(null);

  // Users state
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [envAdminEmail, setEnvAdminEmail] = useState<string | null>(null);
  const [usersSource, setUsersSource] = useState<'mysql' | 'local'>('local');
  const [usersLoading, setUsersLoading] = useState(false);
  const [editingUser, setEditingUser] = useState<{
    id?: number;
    name: string;
    email: string;
    password: string;
    role: AdminRole;
    active: boolean;
  } | null>(null);
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [userSaveLoading, setUserSaveLoading] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);
  const [togglingUserId, setTogglingUserId] = useState<number | null>(null);

  const fetchStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await fetch('/api/admin/status');
      if (res.ok) {
        const data = (await res.json()) as AdminStatusResponse;
        setStatusInfo(data);
      }
    } catch {
      // ignore network glitches
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const fetchOrders = useCallback(async (token: string) => {
    setOrdersLoading(true);
    try {
      const res = await fetch('/api/admin/orders', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setAdminToken(null);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as { orders?: AdminOrder[]; source?: 'mysql' | 'local' };
        const safeOrders = Array.isArray(data.orders)
          ? data.orders.map((o) => ({
              ...o,
              customerName: String(o.customerName || ''),
              condoName: String(o.condoName || ''),
              houseOrApt: String(o.houseOrApt || ''),
              orderCode: String(o.orderCode || ''),
              subtotal: Number(o.subtotal) || 0,
              shippingFee: Number(o.shippingFee) || 0,
              total: Number(o.total) || 0,
              status: ORDER_STATUS_META[o.status] ? o.status : ('novo' as OrderStatus),
              items: Array.isArray(o.items) ? o.items : [],
            }))
          : [];
        setOrders(safeOrders);
        setOrdersSource(data.source === 'mysql' ? 'mysql' : 'local');
      }
    } catch {
      // keep existing state on transient error
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  const fetchProducts = useCallback(async (token: string) => {
    setProductsLoading(true);
    try {
      const res = await fetch('/api/admin/products', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setAdminToken(null);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as { products?: AdminProduct[]; source?: 'mysql' | 'local' };
        const safeProducts = Array.isArray(data.products)
          ? data.products.map((p) => ({
              ...p,
              name: String(p.name || ''),
              code: String(p.code || ''),
              variants: Array.isArray(p.variants) ? p.variants : [],
              active: p.active !== false,
            }))
          : [];
        setProducts(safeProducts);
        setProductsSource(data.source === 'mysql' ? 'mysql' : 'local');
      }
    } catch {
      // keep existing state on transient error
    } finally {
      setProductsLoading(false);
    }
  }, []);

  const fetchCategories = useCallback(async (token: string) => {
    setCategoriesLoading(true);
    try {
      const res = await fetch('/api/admin/categories', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setAdminToken(null);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as {
          categories?: AdminCategory[];
          source?: 'mysql' | 'local';
        };
        if (Array.isArray(data.categories)) {
          setCategories(data.categories);
          setCategoriesSource(data.source === 'mysql' ? 'mysql' : 'local');
        }
      }
    } catch {
      // ignore transient error
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  const fetchUsers = useCallback(async (token: string) => {
    setUsersLoading(true);
    try {
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setAdminToken(null);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as {
          users?: AdminUser[];
          envAdminEmail?: string | null;
          source?: 'mysql' | 'local';
        };
        setUsers(Array.isArray(data.users) ? data.users : []);
        setEnvAdminEmail(data.envAdminEmail || null);
        setUsersSource(data.source === 'mysql' ? 'mysql' : 'local');
      }
    } catch {
      // ignore transient error
    } finally {
      setUsersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    fetchStatus();
  }, [isOpen, fetchStatus]);

  useEffect(() => {
    if (!isOpen || !adminToken) return;
    fetchOrders(adminToken);
    fetchProducts(adminToken);
    fetchCategories(adminToken);
    if (adminRole === 'admin') {
      fetchUsers(adminToken);
    }
  }, [isOpen, adminToken, adminRole, fetchOrders, fetchProducts, fetchCategories, fetchUsers]);

  // Dashboard Metrics
  const dashboardStats = useMemo(() => {
    const pendingCount = orders.filter((o) => o.status === 'novo' || o.status === 'separado').length;
    const deliveredOrders = orders.filter((o) => o.status === 'entregue');
    const deliveredRevenue = deliveredOrders.reduce((sum, o) => sum + o.total, 0);
    const activeProductsCount = products.filter((p) => p.active).length;
    const pausedProductsCount = products.length - activeProductsCount;
    return {
      pendingCount,
      deliveredCount: deliveredOrders.length,
      deliveredRevenue,
      activeProductsCount,
      pausedProductsCount,
    };
  }, [orders, products]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== 'todos' && o.status !== statusFilter) return false;
      if (orderSearch.trim()) {
        const q = orderSearch.toLowerCase().trim();
        return (
          (o.customerName || '').toLowerCase().includes(q) ||
          (o.condoName || '').toLowerCase().includes(q) ||
          (o.orderCode || '').toLowerCase().includes(q) ||
          (o.houseOrApt || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, statusFilter, orderSearch]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (productStockFilter === 'ativos' && !p.active) return false;
      if (productStockFilter === 'pausados' && p.active) return false;
      if (!productSearch.trim()) return true;
      const q = productSearch.toLowerCase().trim();
      return (
        (p.name || '').toLowerCase().includes(q) ||
        (p.code || '').toLowerCase().includes(q) ||
        String(p.codeNumber || '').includes(q)
      );
    });
  }, [products, productStockFilter, productSearch]);

  if (!isOpen) return null;

  const needsFirstSetup =
    statusInfo !== null && !statusInfo.envConfigured && !statusInfo.hasAdminAccount;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (!emailInput.trim()) {
      setAuthError('Informe o login ou e-mail do administrador.');
      return;
    }

    if (needsFirstSetup && !emailInput.includes('@')) {
      setAuthError('Informe um e-mail válido.');
      return;
    }

    if (needsFirstSetup) {
      if (passcodeInput.trim().length < 6) {
        setAuthError('A senha precisa ter pelo menos 6 caracteres.');
        return;
      }
      if (passcodeInput !== confirmPasscodeInput) {
        setAuthError('As senhas digitadas não coincidem.');
        return;
      }
    }

    setAuthSubmitting(true);
    try {
      const endpoint = needsFirstSetup ? '/api/admin/claim' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailInput.trim(),
          passcode: passcodeInput,
        }),
      });
      let data: { token?: string; adminEmail?: string; adminRole?: AdminRole; error?: string } = {};
      try {
        data = (await res.json()) as {
          token?: string;
          adminEmail?: string;
          adminRole?: AdminRole;
          error?: string;
        };
      } catch {
        // non-JSON response
      }
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Falha na autenticação.');
        return;
      }
      const nextRole: AdminRole = data.adminRole === 'operador' ? 'operador' : 'admin';
      setAdminToken(data.token);
      setAdminEmail(data.adminEmail || emailInput.trim().toLowerCase());
      setAdminRole(nextRole);
      if (nextRole !== 'admin' && activeTab === 'users') {
        setActiveTab('orders');
      }
      setPasscodeInput('');
      setConfirmPasscodeInput('');
      fetchStatus();
    } catch {
      setAuthError('Erro de conexão com o servidor.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleUpdateOrderStatus = async (orderId: number, status: OrderStatus) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.status === 401) {
      setAdminToken(null);
      return;
    }
    if (res.ok) {
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
    }
  };

  const openManualOrderModal = () => {
    setManualOrderError(null);
    setManualCustomerName('');
    setManualCondoName('');
    setManualHouseOrApt('');
    setManualPhone('');
    setManualPaymentMethod('pix');
    setManualShippingFee(10);
    setManualStatus('entregue');
    setManualObs('Baixa manual pelo administrador');
    const firstProd = products[0];
    setManualItems(
      firstProd
        ? [{ productId: firstProd.id, variantId: firstProd.variants[0]?.id || '', quantity: 1 }]
        : []
    );
    setShowManualOrderForm(true);
  };

  const handleManualOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setManualOrderError(null);
    if (!manualCustomerName.trim()) {
      setManualOrderError('Informe o nome do cliente.');
      return;
    }
    if (manualItems.length === 0) {
      setManualOrderError('Adicione pelo menos 1 produto.');
      return;
    }

    setManualOrderSubmitting(true);
    try {
      const res = await fetch('/api/admin/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          customerName: manualCustomerName.trim(),
          condoName: manualCondoName.trim() || 'Venda Direta / Balcão',
          houseOrApt: manualHouseOrApt.trim() || '-',
          phone: manualPhone.trim(),
          paymentMethod: manualPaymentMethod,
          shippingFee: manualShippingFee,
          status: manualStatus,
          observations: manualObs.trim(),
          items: manualItems,
        }),
      });
      const data = (await res.json()) as { order?: AdminOrder; error?: string };
      if (!res.ok || !data.order) {
        setManualOrderError(data.error || 'Erro ao lançar pedido.');
        return;
      }
      setShowManualOrderForm(false);
      await fetchOrders(adminToken);
    } catch {
      setManualOrderError('Erro de conexão ao salvar pedido manual.');
    } finally {
      setManualOrderSubmitting(false);
    }
  };

  const handleQuickToggleActive = async (product: AdminProduct) => {
    if (!adminToken) return;
    const nextActive = !product.active;
    setTogglingProductId(product.id);
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(product.id)}/active`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ active: nextActive }),
      });
      if (res.status === 401) {
        setAdminToken(null);
        return;
      }
      if (res.ok) {
        setProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, active: nextActive } : p))
        );
        onCatalogUpdated();
      }
    } finally {
      setTogglingProductId(null);
    }
  };

  const openEditProductForm = (p: AdminProduct) => {
    setIsCreatingProduct(false);
    setProductFormError(null);
    setFragrancesText(p.fragrances ? p.fragrances.join(', ') : '');
    setColorsText(p.colors ? p.colors.join(', ') : '');
    setEditingProduct({
      ...p,
      variants: p.variants.map((v) => ({ ...v })),
    });
  };

  const openNewProductForm = () => {
    const nextNum = products.reduce((max, p) => Math.max(max, p.codeNumber), 0) + 1;
    setIsCreatingProduct(true);
    setProductFormError(null);
    setFragrancesText('');
    setColorsText('');
    setEditingProduct({
      id: `prod-${String(nextNum).padStart(3, '0')}`,
      code: `CÓD. ${String(nextNum).padStart(3, '0')}`,
      codeNumber: nextNum,
      name: '',
      category: categories[0]?.id || 'limpeza-casa',
      variants: [{ id: 'unidade', label: 'Unidade', price: 0 }],
      description: '',
      highlight: '',
      page: 1,
      featured: false,
      imageUrl: '',
      active: true,
    });
  };

  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !adminToken || !editingProduct) return;
    setProductFormError(null);
    setImageUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      const res = await fetch('/api/admin/upload-image', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ dataUrl }),
      });
      const data = (await res.json()) as { imageUrl?: string; error?: string };
      if (!res.ok || !data.imageUrl) {
        setProductFormError(data.error || 'Erro ao enviar foto.');
        return;
      }
      setEditingProduct({ ...editingProduct, imageUrl: data.imageUrl });
    } catch (err) {
      setProductFormError(err instanceof Error ? err.message : 'Erro ao processar foto.');
    } finally {
      setImageUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !editingProduct) return;
    setProductFormError(null);
    setProductSaveLoading(true);
    try {
      const parsedFragrances = fragrancesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const parsedColors = colorsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const payload: AdminProduct = {
        ...editingProduct,
        fragrances: parsedFragrances.length > 0 ? parsedFragrances : undefined,
        colors: parsedColors.length > 0 ? parsedColors : undefined,
      };

      const endpoint = isCreatingProduct
        ? '/api/admin/products'
        : `/api/admin/products/${encodeURIComponent(editingProduct.id)}`;
      const method = isCreatingProduct ? 'POST' : 'PUT';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { product?: AdminProduct; error?: string };
      if (!res.ok || !data.product) {
        setProductFormError(data.error || 'Erro ao salvar produto.');
        return;
      }
      setEditingProduct(null);
      setIsCreatingProduct(false);
      await fetchProducts(adminToken);
      onCatalogUpdated();
    } catch {
      setProductFormError('Erro de comunicação ao salvar produto.');
    } finally {
      setProductSaveLoading(false);
    }
  };

  const updateVariantField = (idx: number, field: keyof ProductVariant, value: string | number) => {
    if (!editingProduct) return;
    const nextVariants = editingProduct.variants.map((v, i) =>
      i === idx ? { ...v, [field]: value } : v
    );
    setEditingProduct({ ...editingProduct, variants: nextVariants });
  };

  // Category Handlers
  const openNewCategoryForm = () => {
    setIsCreatingCategory(true);
    setCategoryError(null);
    setEditingCategory({
      id: '',
      name: '',
      shortName: '',
      description: '',
      pageRange: '-',
      iconName: 'Sparkles',
      badgeColor: 'emerald',
      parentId: null,
      sortOrder: categories.length + 1,
      active: true,
      productCount: 0,
    });
  };

  const openEditCategoryForm = (c: AdminCategory) => {
    setIsCreatingCategory(false);
    setCategoryError(null);
    setEditingCategory({ ...c });
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !editingCategory) return;
    setCategoryError(null);
    setCategorySaveLoading(true);
    try {
      const endpoint = isCreatingCategory
        ? '/api/admin/categories'
        : `/api/admin/categories/${encodeURIComponent(editingCategory.id)}`;
      const method = isCreatingCategory ? 'POST' : 'PUT';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(editingCategory),
      });
      const data = (await res.json()) as { category?: AdminCategory; error?: string };
      if (!res.ok || !data.category) {
        setCategoryError(data.error || 'Erro ao salvar categoria.');
        return;
      }
      setEditingCategory(null);
      setIsCreatingCategory(false);
      await fetchCategories(adminToken);
      onCatalogUpdated();
    } catch {
      setCategoryError('Erro de comunicação ao salvar categoria.');
    } finally {
      setCategorySaveLoading(false);
    }
  };

  const handleToggleCategoryActive = async (c: AdminCategory) => {
    if (!adminToken) return;
    const nextActive = !c.active;
    setTogglingCategoryId(c.id);
    try {
      const res = await fetch(`/api/admin/categories/${encodeURIComponent(c.id)}/active`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ active: nextActive }),
      });
      if (res.status === 401) {
        setAdminToken(null);
        return;
      }
      if (res.ok) {
        setCategories((prev) =>
          prev.map((item) => (item.id === c.id ? { ...item, active: nextActive } : item))
        );
        onCatalogUpdated();
      }
    } finally {
      setTogglingCategoryId(null);
    }
  };

  const handleDeleteCategory = async (c: AdminCategory) => {
    if (!adminToken) return;
    setCategoryError(null);
    if (!window.confirm(`Deseja excluir a categoria "${c.name}"?`)) return;
    try {
      const res = await fetch(`/api/admin/categories/${encodeURIComponent(c.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = (await res.json()) as { deleted?: boolean; error?: string };
      if (!res.ok) {
        setCategoryError(data.error || 'Não foi possível excluir a categoria.');
        return;
      }
      await fetchCategories(adminToken);
      onCatalogUpdated();
    } catch {
      setCategoryError('Erro de comunicação ao excluir categoria.');
    }
  };

  // User Handlers
  const openNewUserForm = () => {
    setIsCreatingUser(true);
    setUserError(null);
    setEditingUser({
      name: '',
      email: '',
      password: '',
      role: 'operador',
      active: true,
    });
  };

  const openEditUserForm = (u: AdminUser) => {
    setIsCreatingUser(false);
    setUserError(null);
    setEditingUser({
      id: u.id,
      name: u.name,
      email: u.email,
      password: '',
      role: u.role,
      active: u.active,
    });
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !editingUser) return;
    setUserError(null);
    if (isCreatingUser && editingUser.password.trim().length < 6) {
      setUserError('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    setUserSaveLoading(true);
    try {
      const endpoint = isCreatingUser
        ? '/api/admin/users'
        : `/api/admin/users/${editingUser.id}`;
      const method = isCreatingUser ? 'POST' : 'PUT';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(editingUser),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setUserError(data.error || 'Erro ao salvar usuário.');
        return;
      }
      setEditingUser(null);
      setIsCreatingUser(false);
      await fetchUsers(adminToken);
    } catch {
      setUserError('Erro de comunicação ao salvar usuário.');
    } finally {
      setUserSaveLoading(false);
    }
  };

  const handleToggleUserActive = async (u: AdminUser) => {
    if (!adminToken) return;
    setUserError(null);
    const nextActive = !u.active;
    setTogglingUserId(u.id);
    try {
      const res = await fetch(`/api/admin/users/${u.id}/active`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ active: nextActive }),
      });
      const data = (await res.json()) as { updated?: boolean; error?: string };
      if (!res.ok) {
        setUserError(data.error || 'Erro ao atualizar status do usuário.');
        return;
      }
      setUsers((prev) => prev.map((item) => (item.id === u.id ? { ...item, active: nextActive } : item)));
    } finally {
      setTogglingUserId(null);
    }
  };

  const handleDeleteUser = async (u: AdminUser) => {
    if (!adminToken) return;
    setUserError(null);
    if (!window.confirm(`Deseja excluir o usuário "${u.name}" (${u.email})?`)) return;
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = (await res.json()) as { deleted?: boolean; error?: string };
      if (!res.ok) {
        setUserError(data.error || 'Não foi possível excluir o usuário.');
        return;
      }
      await fetchUsers(adminToken);
    } catch {
      setUserError('Erro de comunicação ao excluir usuário.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <div className="w-full flex-1 flex flex-col bg-slate-100">
        {/* Top Bar */}
        <div className="bg-slate-900 text-white px-4 sm:px-8 py-4 flex items-center justify-between border-b border-slate-800 shrink-0 gap-3 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold brand-font leading-tight truncate">
                Dashboard Administrativo • Lojão da 7
              </h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-300 mt-0.5">
                {statusLoading ? (
                  <span>Verificando banco...</span>
                ) : statusInfo?.dbConnected ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    MySQL Hostinger Conectado
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Modo Local
                  </span>
                )}
                {adminToken && adminEmail && (
                  <span className="text-slate-400 truncate">• Admin: {adminEmail}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {adminToken && (
              <button
                type="button"
                onClick={() => setAdminToken(null)}
                className="px-3 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Ir para a Loja</span>
            </button>
          </div>
        </div>

        {/* Auth Screen */}
        {!adminToken ? (
          <div
            key="auth-screen"
            className="p-6 sm:p-10 overflow-y-auto flex-1 bg-slate-50 flex items-center justify-center"
          >
            <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-sm space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    <span>
                      {needsFirstSetup ? 'Cadastrar Administrador Único' : 'Login do Administrador'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    <span>
                      {needsFirstSetup
                        ? 'Defina seu e-mail e senha exclusivos para gerenciar pedidos, estoque, textos e fotos.'
                        : statusInfo?.envConfigured
                        ? 'Entre com o login e senha cadastrados nas variáveis de ambiente (.env / Secrets).'
                        : 'Entre com seu login/e-mail e senha de administrador.'}
                    </span>
                  </p>
                </div>
              </div>

              {statusInfo?.dbErrorSummary && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                  {statusInfo.dbErrorSummary}
                </div>
              )}

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {needsFirstSetup ? 'E-mail do Administrador' : 'Login ou E-mail do Administrador'}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type={needsFirstSetup ? 'email' : 'text'}
                      autoComplete="username"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder={needsFirstSetup ? 'seuemail@dominio.com' : 'Login ou e-mail cadastrado'}
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-600"
                      required
                      autoFocus
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    <span>{needsFirstSetup ? 'Senha (mín. 6 caracteres)' : 'Senha'}</span>
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="password"
                      value={passcodeInput}
                      onChange={(e) => setPasscodeInput(e.target.value)}
                      placeholder="Digite sua senha..."
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-600"
                      required
                    />
                  </div>
                </div>

                {needsFirstSetup && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Confirmar Senha
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="password"
                        value={confirmPasscodeInput}
                        onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                        placeholder="Repita a senha..."
                        className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-600"
                        required
                      />
                    </div>
                  </div>
                )}

                {authError && (
                  <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-bold rounded-xl transition-colors cursor-pointer"
                >
                  <span>
                    {authSubmitting
                      ? 'Validando...'
                      : needsFirstSetup
                      ? 'Criar Acesso e Entrar'
                      : 'Entrar no Dashboard'}
                  </span>
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div
            key="dashboard-screen"
            className="flex flex-col flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 gap-4"
          >
            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 shadow-2xs">
                <div className="text-[11px] font-semibold text-amber-900">Pedidos Pendentes</div>
                <div className="text-2xl font-black text-slate-900 tabular-nums mt-0.5">
                  {dashboardStats.pendingCount}
                </div>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 shadow-2xs">
                <div className="text-[11px] font-semibold text-emerald-900">Entregues / Baixados</div>
                <div className="text-2xl font-black text-slate-900 tabular-nums mt-0.5">
                  {dashboardStats.deliveredCount}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
                <div className="text-[11px] font-semibold text-slate-600">Total Entregue</div>
                <div className="text-2xl font-black text-emerald-800 tabular-nums mt-0.5">
                  {formatCurrency(dashboardStats.deliveredRevenue)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
                <div className="text-[11px] font-semibold text-slate-600">Produtos no Catálogo</div>
                <div className="text-sm sm:text-base font-black text-slate-900 mt-1 tabular-nums">
                  {dashboardStats.activeProductsCount} disponíveis
                  {dashboardStats.pausedProductsCount > 0 && (
                    <span className="text-xs font-bold text-rose-600 ml-1.5">
                      ({dashboardStats.pausedProductsCount} indisponíveis)
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col flex-1">
              <div className="px-4 sm:px-6 pt-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2 overflow-x-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className={`px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                    activeTab === 'orders'
                      ? 'bg-white text-emerald-800 border-emerald-700'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Pedidos ({orders.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('products')}
                  className={`px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                    activeTab === 'products'
                      ? 'bg-white text-emerald-800 border-emerald-700'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  <Package className="w-4 h-4" />
                  <span>Produtos, Textos e Fotos ({products.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('categories')}
                  className={`px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                    activeTab === 'categories'
                      ? 'bg-white text-emerald-800 border-emerald-700'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  <Tags className="w-4 h-4" />
                  <span>Categorias ({categories.length})</span>
                </button>

                {adminRole === 'admin' && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('users')}
                    className={`px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                      activeTab === 'users'
                        ? 'bg-white text-emerald-800 border-emerald-700'
                        : 'text-slate-600 border-transparent hover:text-slate-900'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    <span>Usuários ({users.length + (envAdminEmail ? 1 : 0)})</span>
                  </button>
                )}
              </div>

              {/* Tab Content */}
              <div className="flex-1 p-4 sm:p-6 bg-slate-50/60">
              {/* TAB 1: ORDERS */}
              {activeTab === 'orders' && (
                <div key="tab-orders" className="space-y-4">
                  {/* Manual Order Form Drawer/Box */}
                  {showManualOrderForm && (
                    <form
                      onSubmit={handleManualOrderSubmit}
                      className="bg-white rounded-2xl border-2 border-emerald-600/30 p-5 shadow-sm space-y-4"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">
                            Lançar Pedido / Baixa Manual
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Para pedidos recebidos diretamente no WhatsApp ou vendas presenciais.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowManualOrderForm(false)}
                          className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          Fechar
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Nome do Cliente *
                          </label>
                          <input
                            type="text"
                            value={manualCustomerName}
                            onChange={(e) => setManualCustomerName(e.target.value)}
                            placeholder="Ex: Maria Clara"
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Condomínio
                          </label>
                          <input
                            type="text"
                            value={manualCondoName}
                            onChange={(e) => setManualCondoName(e.target.value)}
                            placeholder="Ex: Damha I (ou Balcão)"
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Casa / Apto / Telefone
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={manualHouseOrApt}
                              onChange={(e) => setManualHouseOrApt(e.target.value)}
                              placeholder="Casa / Apto"
                              className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                            />
                            <input
                              type="text"
                              value={manualPhone}
                              onChange={(e) => setManualPhone(e.target.value)}
                              placeholder="WhatsApp"
                              className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Manual items selector */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-semibold text-slate-600">
                            Itens do Pedido
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              const p = products[0];
                              if (!p) return;
                              setManualItems([
                                ...manualItems,
                                { productId: p.id, variantId: p.variants[0]?.id || '', quantity: 1 },
                              ]);
                            }}
                            className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                          >
                            + Adicionar Item
                          </button>
                        </div>

                        {manualItems.map((item, idx) => {
                          const prod = products.find((p) => p.id === item.productId);
                          return (
                            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                              <select
                                value={item.productId}
                                onChange={(e) => {
                                  const nextProd = products.find((p) => p.id === e.target.value);
                                  setManualItems(
                                    manualItems.map((m, i) =>
                                      i === idx
                                        ? {
                                            ...m,
                                            productId: e.target.value,
                                            variantId: nextProd?.variants[0]?.id || '',
                                          }
                                        : m
                                    )
                                  );
                                }}
                                className="sm:col-span-6 px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                              >
                                {products.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.code} — {p.name}
                                  </option>
                                ))}
                              </select>

                              <select
                                value={item.variantId}
                                onChange={(e) =>
                                  setManualItems(
                                    manualItems.map((m, i) =>
                                      i === idx ? { ...m, variantId: e.target.value } : m
                                    )
                                  )
                                }
                                className="sm:col-span-3 px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                              >
                                {(prod?.variants || []).map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.label} ({formatCurrency(v.price)})
                                  </option>
                                ))}
                              </select>

                              <input
                                type="number"
                                min={1}
                                max={999}
                                value={item.quantity}
                                onChange={(e) =>
                                  setManualItems(
                                    manualItems.map((m, i) =>
                                      i === idx ? { ...m, quantity: Math.max(1, Number(e.target.value) || 1) } : m
                                    )
                                  )
                                }
                                className="sm:col-span-2 px-2.5 py-2 text-xs border border-slate-300 rounded-lg tabular-nums"
                              />

                              <button
                                type="button"
                                onClick={() =>
                                  setManualItems(manualItems.filter((_, i) => i !== idx))
                                }
                                className="sm:col-span-1 p-2 text-rose-600 hover:bg-rose-50 rounded-lg flex justify-center cursor-pointer"
                                title="Remover item"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Pagamento
                          </label>
                          <select
                            value={manualPaymentMethod}
                            onChange={(e) =>
                              setManualPaymentMethod(e.target.value as 'pix' | 'cartao' | 'dinheiro')
                            }
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="pix">Pix</option>
                            <option value="cartao">Cartão</option>
                            <option value="dinheiro">Dinheiro</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Frete (R$)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            value={manualShippingFee}
                            onChange={(e) => setManualShippingFee(Number(e.target.value) || 0)}
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg tabular-nums"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Status do Lançamento
                          </label>
                          <select
                            value={manualStatus}
                            onChange={(e) => setManualStatus(e.target.value as OrderStatus)}
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="entregue">Entregue (Baixa imediata)</option>
                            <option value="novo">Novo Pedido</option>
                            <option value="separado">Separado</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Observação
                          </label>
                          <input
                            type="text"
                            value={manualObs}
                            onChange={(e) => setManualObs(e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>

                      {manualOrderError && (
                        <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
                          {manualOrderError}
                        </p>
                      )}

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowManualOrderForm(false)}
                          className="px-4 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={manualOrderSubmitting}
                          className="px-5 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl cursor-pointer disabled:opacity-60"
                        >
                          {manualOrderSubmitting ? 'Salvando...' : 'Registrar Pedido'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Orders Filter & Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['todos', 'novo', 'separado', 'entregue', 'cancelado'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStatusFilter(st)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            statusFilter === st
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {st === 'todos' ? 'Todos' : ORDER_STATUS_META[st].label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={orderSearch}
                          onChange={(e) => setOrderSearch(e.target.value)}
                          placeholder="Buscar cliente, código..."
                          className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg w-48"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={openManualOrderModal}
                        className="px-3 py-1.5 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Lançar Pedido Manual</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => fetchOrders(adminToken)}
                        className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-100 rounded-lg flex items-center gap-1.5 cursor-pointer"
                        title={`Origem: ${ordersSource === 'mysql' ? 'MySQL Hostinger' : 'Memória'}`}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
                        <span>Atualizar</span>
                      </button>
                    </div>
                  </div>

                  {filteredOrders.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
                      <ShoppingBag className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-sm font-bold text-slate-800">Nenhum pedido encontrado</p>
                      <p className="text-xs text-slate-500">
                        Os pedidos enviados pelo carrinho dos clientes aparecerão aqui, ou clique em{' '}
                        <strong>Lançar Pedido Manual</strong> para registrar uma venda ou baixa direta.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredOrders.map((order) => (
                        <div
                          key={order.id}
                          className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-black px-2 py-0.5 bg-slate-900 text-amber-400 rounded-md">
                                  {order.orderCode}
                                </span>
                                <span className="text-sm font-bold text-slate-900">
                                  {order.customerName}
                                </span>
                                <span
                                  className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                                    (ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.novo).badge
                                  }`}
                                >
                                  {(ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.novo).label}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 mt-1">
                                <strong>{order.condoName}</strong> • {order.houseOrApt}
                                {order.phone ? ` • Tel: ${order.phone}` : ''} • Pagamento:{' '}
                                <strong>{PAYMENT_LABELS[order.paymentMethod] || order.paymentMethod}</strong>
                              </p>
                              {order.observations && (
                                <p className="text-xs text-slate-500 mt-0.5">Obs: {order.observations}</p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <div className="text-right mr-2">
                                <div className="text-[11px] text-slate-500">
                                  Itens {formatCurrency(order.subtotal)} + Frete {formatCurrency(order.shippingFee)}
                                </div>
                                <div className="text-base font-black text-emerald-800 tabular-nums">
                                  {formatCurrency(order.total)}
                                </div>
                              </div>

                              {order.status === 'novo' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateOrderStatus(order.id, 'separado')}
                                  className="px-2.5 py-1.5 text-xs font-bold bg-sky-100 hover:bg-sky-200 text-sky-900 rounded-lg cursor-pointer"
                                >
                                  Separar
                                </button>
                              )}

                              {(order.status === 'novo' || order.status === 'separado') && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateOrderStatus(order.id, 'entregue')}
                                  className="px-2.5 py-1.5 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg cursor-pointer"
                                >
                                  Dar Baixa (Entregue)
                                </button>
                              )}

                              <select
                                value={order.status}
                                onChange={(e) =>
                                  handleUpdateOrderStatus(order.id, e.target.value as OrderStatus)
                                }
                                className="text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 cursor-pointer"
                              >
                                <option value="novo">Novo</option>
                                <option value="separado">Separado</option>
                                <option value="entregue">Entregue</option>
                                <option value="cancelado">Cancelado</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                            {(Array.isArray(order.items) ? order.items : []).map((item, idx) => (
                              <div
                                key={`${order.id}-${idx}`}
                                className="bg-slate-50 px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2"
                              >
                                <span className="text-slate-700 truncate">
                                  <strong>{item.quantity}x</strong> [{item.productCode}] {item.productName} ({item.variantLabel}
                                  {item.fragrance ? ` • ${item.fragrance}` : ''}
                                  {item.color ? ` • ${item.color}` : ''})
                                </span>
                                <span className="font-bold text-slate-900 shrink-0 tabular-nums">
                                  {formatCurrency(item.subtotal)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: PRODUCTS */}
              {activeTab === 'products' && (
                <div key="tab-products" className="space-y-4">
                  {editingProduct ? (
                    <form
                      onSubmit={handleSaveProduct}
                      className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5 shadow-xs"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <h3 className="text-sm font-bold text-slate-900">
                          {isCreatingProduct
                            ? 'Cadastrar Novo Produto'
                            : `Editar ${editingProduct.code} — ${editingProduct.name}`}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(null);
                            setIsCreatingProduct(false);
                          }}
                          className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          Voltar à lista
                        </button>
                      </div>

                      {/* Photo + Core Info */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        {/* Image Upload & Preview Box */}
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            Foto do Produto
                          </label>

                          <div className="w-full h-40 bg-white rounded-xl border border-slate-200 flex items-center justify-center overflow-hidden p-2">
                            {editingProduct.imageUrl ? (
                              <img
                                src={editingProduct.imageUrl}
                                alt={editingProduct.name || 'Preview'}
                                className="max-h-full max-w-full object-contain"
                              />
                            ) : (
                              <div className="text-center text-slate-400 space-y-1">
                                <ImageIcon className="w-8 h-8 mx-auto" />
                                <span className="text-[11px] block">Sem foto definida</span>
                              </div>
                            )}
                          </div>

                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleImageFileSelect}
                            className="hidden"
                          />

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              disabled={imageUploading}
                              className="flex-1 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>{imageUploading ? 'Enviando...' : 'Trocar Foto'}</span>
                            </button>

                            {editingProduct.imageUrl && (
                              <button
                                type="button"
                                onClick={() => setEditingProduct({ ...editingProduct, imageUrl: '' })}
                                className="px-2.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                Remover
                              </button>
                            )}
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                              Ou cole o link da imagem (HTTPS ou caminho local)
                            </label>
                            <input
                              type="text"
                              value={editingProduct.imageUrl || ''}
                              onChange={(e) =>
                                setEditingProduct({ ...editingProduct, imageUrl: e.target.value })
                              }
                              placeholder="/images/products/prod-001.png"
                              className="w-full px-2.5 py-1.5 text-[11px] bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                        </div>

                        {/* Text & Category Fields */}
                        <div className="md:col-span-2 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Nº Código *
                              </label>
                              <input
                                type="number"
                                min={1}
                                value={editingProduct.codeNumber}
                                onChange={(e) => {
                                  const num = Number(e.target.value) || 1;
                                  setEditingProduct({
                                    ...editingProduct,
                                    codeNumber: num,
                                    code: `CÓD. ${String(num).padStart(3, '0')}`,
                                  });
                                }}
                                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Nome do Produto *
                              </label>
                              <input
                                type="text"
                                value={editingProduct.name}
                                onChange={(e) =>
                                  setEditingProduct({ ...editingProduct, name: e.target.value })
                                }
                                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                                required
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Categoria *
                              </label>
                              <select
                                value={editingProduct.category}
                                onChange={(e) =>
                                  setEditingProduct({
                                    ...editingProduct,
                                    category: e.target.value as CategoryId,
                                  })
                                }
                                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                              >
                                {(() => {
                                  const sourceCats = categories.length > 0 ? categories : CATEGORIES;
                                  const parents = sourceCats.filter((c) => !c.parentId);
                                  const orphans = sourceCats.filter(
                                    (c) => c.parentId && !parents.some((p) => p.id === c.parentId)
                                  );
                                  return (
                                    <>
                                      {parents.map((parent) => {
                                        const subs = sourceCats.filter((c) => c.parentId === parent.id);
                                        return (
                                          <React.Fragment key={parent.id}>
                                            <option value={parent.id}>{parent.name}</option>
                                            {subs.map((sub) => (
                                              <option key={sub.id} value={sub.id}>
                                                {'\u00A0\u00A0↳ '}
                                                {sub.name}
                                              </option>
                                            ))}
                                          </React.Fragment>
                                        );
                                      })}
                                      {orphans.map((c) => (
                                        <option key={c.id} value={c.id}>
                                          {c.name}
                                        </option>
                                      ))}
                                    </>
                                  );
                                })()}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Selo / Texto de Destaque (opcional)
                              </label>
                              <input
                                type="text"
                                value={editingProduct.highlight || ''}
                                onChange={(e) =>
                                  setEditingProduct({ ...editingProduct, highlight: e.target.value })
                                }
                                placeholder="Ex: Mais vendido, Super concentrado"
                                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Descrição / Texto do Produto
                            </label>
                            <textarea
                              rows={3}
                              value={editingProduct.description || ''}
                              onChange={(e) =>
                                setEditingProduct({ ...editingProduct, description: e.target.value })
                              }
                              placeholder="Descreva os benefícios, modo de uso ou detalhes do produto..."
                              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg resize-y"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Fragrâncias (separadas por vírgula)
                              </label>
                              <input
                                type="text"
                                value={fragrancesText}
                                onChange={(e) => setFragrancesText(e.target.value)}
                                placeholder="Ex: Lavanda, Limão, Eucalipto"
                                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Cores (separadas por vírgula)
                              </label>
                              <input
                                type="text"
                                value={colorsText}
                                onChange={(e) => setColorsText(e.target.value)}
                                placeholder="Ex: Azul, Verde, Cinza"
                                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Variants */}
                      <div className="pt-2 border-t border-slate-100">
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-[11px] font-semibold text-slate-700">
                            Tamanhos e Preços (R$) *
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingProduct({
                                ...editingProduct,
                                variants: [
                                  ...editingProduct.variants,
                                  {
                                    id: `var-${editingProduct.variants.length + 1}`,
                                    label: '',
                                    price: 0,
                                  },
                                ],
                              })
                            }
                            className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                          >
                            + Adicionar Variação
                          </button>
                        </div>

                        <div className="space-y-2">
                          {editingProduct.variants.map((v, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                              <input
                                type="text"
                                placeholder="Ex: 5 Litros"
                                value={v.label}
                                onChange={(e) => updateVariantField(idx, 'label', e.target.value)}
                                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                                required
                              />
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                placeholder="Preço"
                                value={v.price}
                                onChange={(e) =>
                                  updateVariantField(idx, 'price', Number(e.target.value))
                                }
                                className="w-28 px-3 py-2 text-xs border border-slate-300 rounded-lg tabular-nums"
                                required
                              />
                              {editingProduct.variants.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingProduct({
                                      ...editingProduct,
                                      variants: editingProduct.variants.filter((_, i) => i !== idx),
                                    })
                                  }
                                  className="px-2 py-2 text-xs text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                >
                                  Remover
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-6 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editingProduct.active}
                            onChange={(e) =>
                              setEditingProduct({ ...editingProduct, active: e.target.checked })
                            }
                          />
                          <span>Produto ativo (disponível em estoque)</span>
                        </label>

                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(editingProduct.featured)}
                            onChange={(e) =>
                              setEditingProduct({ ...editingProduct, featured: e.target.checked })
                            }
                          />
                          <span>Produto em destaque</span>
                        </label>
                      </div>

                      {productFormError && (
                        <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
                          {productFormError}
                        </p>
                      )}

                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(null);
                            setIsCreatingProduct(false);
                          }}
                          className="px-4 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={productSaveLoading}
                          className="px-5 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl cursor-pointer disabled:opacity-60"
                        >
                          {productSaveLoading ? 'Salvando...' : 'Salvar Alterações'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                              type="text"
                              placeholder="Buscar por código ou nome..."
                              value={productSearch}
                              onChange={(e) => setProductSearch(e.target.value)}
                              className="w-full sm:w-64 pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                            />
                          </div>

                          <div className="flex items-center gap-1">
                            {(
                              [
                                { id: 'todos', label: 'Todos' },
                                { id: 'ativos', label: 'Disponíveis' },
                                { id: 'pausados', label: 'Indisponíveis' },
                              ] as const
                            ).map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => setProductStockFilter(f.id)}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                                  productStockFilter === f.id
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {f.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-500">
                            Origem:{' '}
                            <strong>
                              {productsSource === 'mysql' ? 'MySQL Hostinger' : 'Catálogo local'}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={openNewProductForm}
                            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Novo Produto</span>
                          </button>
                        </div>
                      </div>

                      {productsLoading ? (
                        <div className="p-8 text-center text-xs text-slate-500">
                          Carregando produtos...
                        </div>
                      ) : (
                        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                          <div className="divide-y divide-slate-100">
                            {filteredProducts.map((p) => (
                              <div
                                key={p.id}
                                className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                                  p.active ? 'hover:bg-slate-50' : 'bg-slate-100/80 opacity-75'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-12 h-12 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden p-1">
                                    {p.imageUrl ? (
                                      <img
                                        src={p.imageUrl}
                                        alt={p.name}
                                        className="w-full h-full object-contain"
                                      />
                                    ) : (
                                      <ImageIcon className="w-5 h-5 text-slate-300" />
                                    )}
                                  </div>

                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-[11px] font-black px-1.5 py-0.5 bg-amber-300 text-slate-900 rounded">
                                        {p.code}
                                      </span>
                                      <span className="text-xs font-bold text-slate-900 truncate">
                                        {p.name}
                                      </span>
                                      {!p.active && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 bg-rose-100 text-rose-800 rounded">
                                          Indisponível (Oculto na loja)
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap gap-2">
                                      {p.variants.map((v) => (
                                        <span key={v.id}>
                                          {v.label}: <strong>{formatCurrency(v.price)}</strong>
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                  <button
                                    type="button"
                                    disabled={togglingProductId === p.id}
                                    onClick={() => handleQuickToggleActive(p)}
                                    className={`px-3 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1.5 border cursor-pointer transition-colors disabled:opacity-50 ${
                                      p.active
                                        ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                                        : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200'
                                    }`}
                                    title={p.active ? 'Clique para marcar como Indisponível' : 'Clique para marcar como Disponível'}
                                  >
                                    <Power className="w-3.5 h-3.5" />
                                    <span>{p.active ? 'Disponível' : 'Indisponível'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => openEditProductForm(p)}
                                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Editar Texto / Foto</span>
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* TAB 3: CATEGORIES */}
              {activeTab === 'categories' && (
                <div key="tab-categories" className="space-y-4">
                  {editingCategory ? (
                    <form
                      onSubmit={handleSaveCategory}
                      className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <h3 className="text-sm font-bold text-slate-900">
                          {isCreatingCategory
                            ? 'Nova Categoria de Produtos'
                            : `Editar Categoria: ${editingCategory.name}`}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCategory(null);
                            setIsCreatingCategory(false);
                            setCategoryError(null);
                          }}
                          className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Nome Completo *
                          </label>
                          <input
                            type="text"
                            value={editingCategory.name}
                            onChange={(e) =>
                              setEditingCategory({ ...editingCategory, name: e.target.value })
                            }
                            placeholder="Ex: Limpeza da casa"
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Nome Curto (barra de filtros) *
                          </label>
                          <input
                            type="text"
                            value={editingCategory.shortName}
                            onChange={(e) =>
                              setEditingCategory({ ...editingCategory, shortName: e.target.value })
                            }
                            placeholder="Ex: Casa"
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Identificador (slug)
                          </label>
                          <input
                            type="text"
                            value={editingCategory.id}
                            disabled={!isCreatingCategory}
                            onChange={(e) =>
                              setEditingCategory({ ...editingCategory, id: e.target.value })
                            }
                            placeholder="Gerado automaticamente se vazio"
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg disabled:bg-slate-100 disabled:text-slate-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Categoria Principal / Pai (opcional)
                          </label>
                          {(() => {
                            const hasChildren =
                              !isCreatingCategory &&
                              categories.some((c) => c.parentId === editingCategory.id);
                            const parentOptions = categories.filter(
                              (c) => !c.parentId && c.id !== editingCategory.id
                            );
                            return (
                              <>
                                <select
                                  value={editingCategory.parentId || ''}
                                  disabled={hasChildren}
                                  onChange={(e) =>
                                    setEditingCategory({
                                      ...editingCategory,
                                      parentId: e.target.value ? e.target.value : null,
                                    })
                                  }
                                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-500"
                                >
                                  <option value="">Nenhuma (Categoria principal)</option>
                                  {parentOptions.map((parent) => (
                                    <option key={parent.id} value={parent.id}>
                                      Subcategoria de: {parent.name}
                                    </option>
                                  ))}
                                </select>
                                {hasChildren && (
                                  <p className="text-[10px] text-amber-700 mt-1">
                                    Esta categoria possui subcategorias e não pode se tornar subcategoria.
                                  </p>
                                )}
                              </>
                            );
                          })()}
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Descrição
                          </label>
                          <input
                            type="text"
                            value={editingCategory.description}
                            onChange={(e) =>
                              setEditingCategory({ ...editingCategory, description: e.target.value })
                            }
                            placeholder="Resumo exibido no cabeçalho da seção..."
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Ordem de Exibição
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editingCategory.sortOrder}
                            onChange={(e) =>
                              setEditingCategory({
                                ...editingCategory,
                                sortOrder: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg tabular-nums"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Páginas do Catálogo PDF
                          </label>
                          <input
                            type="text"
                            value={editingCategory.pageRange}
                            onChange={(e) =>
                              setEditingCategory({ ...editingCategory, pageRange: e.target.value })
                            }
                            placeholder="Ex: 03 - 06"
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Ícone
                          </label>
                          <select
                            value={editingCategory.iconName}
                            onChange={(e) =>
                              setEditingCategory({ ...editingCategory, iconName: e.target.value })
                            }
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="Sparkles">Brilho / Limpeza</option>
                            <option value="Layers">Camadas / Pisos</option>
                            <option value="Shirt">Roupas / Lavanderia</option>
                            <option value="HeartHandshake">Perfumes / Cuidados</option>
                            <option value="Wrench">Ferramentas / Mops</option>
                            <option value="Brush">Escovas / Panos</option>
                            <option value="Trash2">Sacos de Lixo</option>
                            <option value="Droplets">Água / Piscina</option>
                            <option value="Package">Embalagens / Geral</option>
                            <option value="Tag">Etiqueta / Ofertas</option>
                            <option value="Star">Destaque</option>
                            <option value="Grid">Grade</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Cor do Ícone
                          </label>
                          <select
                            value={editingCategory.badgeColor}
                            onChange={(e) =>
                              setEditingCategory({ ...editingCategory, badgeColor: e.target.value })
                            }
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="emerald">Verde Esmeralda</option>
                            <option value="teal">Verde Água (Teal)</option>
                            <option value="amber">Âmbar / Dourado</option>
                            <option value="indigo">Índigo</option>
                            <option value="rose">Rosa</option>
                            <option value="blue">Azul</option>
                            <option value="cyan">Ciano</option>
                            <option value="zinc">Cinza</option>
                          </select>
                        </div>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={editingCategory.active}
                          onChange={(e) =>
                            setEditingCategory({ ...editingCategory, active: e.target.checked })
                          }
                        />
                        <span>Categoria ativa (visível na loja)</span>
                      </label>

                      {categoryError && (
                        <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
                          {categoryError}
                        </p>
                      )}

                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCategory(null);
                            setIsCreatingCategory(false);
                            setCategoryError(null);
                          }}
                          className="px-4 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={categorySaveLoading}
                          className="px-5 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl cursor-pointer disabled:opacity-60"
                        >
                          {categorySaveLoading ? 'Salvando...' : 'Salvar Categoria'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">
                            Categorias de Produtos ({categories.length})
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Organize as seções exibidas na barra de filtros e no menu do catálogo.
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-500">
                            Origem:{' '}
                            <strong>
                              {categoriesSource === 'mysql' ? 'MySQL Hostinger' : 'Catálogo local'}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={openNewCategoryForm}
                            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Nova Categoria</span>
                          </button>
                        </div>
                      </div>

                      {categoryError && (
                        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800">
                          {categoryError}
                        </div>
                      )}

                      {categoriesLoading ? (
                        <div className="p-8 text-center text-xs text-slate-500">
                          Carregando categorias...
                        </div>
                      ) : (
                        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                          <div className="divide-y divide-slate-100">
                            {(() => {
                              const topLevel = categories.filter((c) => !c.parentId);
                              const ordered: AdminCategory[] = [];
                              topLevel.forEach((parent) => {
                                ordered.push(parent);
                                categories
                                  .filter((c) => c.parentId === parent.id)
                                  .forEach((sub) => ordered.push(sub));
                              });
                              categories.forEach((c) => {
                                if (!ordered.some((o) => o.id === c.id)) {
                                  ordered.push(c);
                                }
                              });
                              return ordered.map((cat) => {
                                const parentCat = cat.parentId
                                  ? categories.find((c) => c.id === cat.parentId)
                                  : null;
                                return (
                                  <div
                                    key={cat.id}
                                    className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                                      cat.parentId
                                        ? 'sm:pl-10 bg-slate-50/60 border-l-4 border-l-emerald-500/50'
                                        : ''
                                    } ${cat.active ? 'hover:bg-slate-50' : 'bg-slate-100/80 opacity-75'}`}
                                  >
                                    <div className="min-w-0 space-y-1">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-[11px] font-bold px-2 py-0.5 bg-slate-100 text-slate-700 rounded border border-slate-200 tabular-nums">
                                          #{cat.sortOrder}
                                        </span>
                                        {cat.parentId && (
                                          <span className="text-[10px] font-bold px-2 py-0.5 bg-teal-50 text-teal-800 border border-teal-200 rounded">
                                            ↳ Subcategoria{parentCat ? ` de ${parentCat.shortName}` : ''}
                                          </span>
                                        )}
                                        <span className="text-xs font-bold text-slate-900">
                                          {cat.name}
                                        </span>
                                        <span className="text-[11px] text-slate-500">
                                          ({cat.shortName})
                                        </span>
                                        <span className="text-[10px] font-mono px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded">
                                          {cat.id}
                                        </span>
                                        <span className="text-[10px] font-semibold px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded">
                                          {cat.productCount} {cat.productCount === 1 ? 'produto' : 'produtos'}
                                        </span>
                                        {!cat.active && (
                                          <span className="text-[10px] font-bold px-2 py-0.5 bg-rose-100 text-rose-800 rounded">
                                            Oculta na loja
                                          </span>
                                        )}
                                      </div>
                                      {cat.description && (
                                        <p className="text-[11px] text-slate-500">{cat.description}</p>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                      <button
                                        type="button"
                                        disabled={togglingCategoryId === cat.id}
                                        onClick={() => handleToggleCategoryActive(cat)}
                                        className={`px-3 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1.5 border cursor-pointer transition-colors disabled:opacity-50 ${
                                          cat.active
                                            ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                                            : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200'
                                        }`}
                                      >
                                        <Power className="w-3.5 h-3.5" />
                                        <span>{cat.active ? 'Ativa' : 'Oculta'}</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => openEditCategoryForm(cat)}
                                        className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                        <span>Editar</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => handleDeleteCategory(cat)}
                                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-200 cursor-pointer"
                                        title="Excluir categoria"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              });
                            })()}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* TAB 4: USERS */}
              {activeTab === 'users' && adminRole === 'admin' && (
                <div key="tab-users" className="space-y-4">
                  {editingUser ? (
                    <form
                      onSubmit={handleSaveUser}
                      className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <h3 className="text-sm font-bold text-slate-900">
                          {isCreatingUser ? 'Cadastrar Novo Usuário' : `Editar Usuário: ${editingUser.name}`}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingUser(null);
                            setIsCreatingUser(false);
                            setUserError(null);
                          }}
                          className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Nome Completo *
                          </label>
                          <input
                            type="text"
                            value={editingUser.name}
                            onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                            placeholder="Ex: João Silva"
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Login ou E-mail de Acesso *
                          </label>
                          <input
                            type="text"
                            value={editingUser.email}
                            onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                            placeholder="Ex: joao@lojaoda7.com.br ou joao"
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            {isCreatingUser
                              ? 'Senha (mín. 6 caracteres) *'
                              : 'Nova Senha (deixe em branco para manter a atual)'}
                          </label>
                          <input
                            type="password"
                            value={editingUser.password}
                            onChange={(e) =>
                              setEditingUser({ ...editingUser, password: e.target.value })
                            }
                            placeholder={isCreatingUser ? 'Mínimo 6 caracteres' : '••••••••'}
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                            required={isCreatingUser}
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Perfil de Permissão *
                          </label>
                          <select
                            value={editingUser.role}
                            onChange={(e) =>
                              setEditingUser({
                                ...editingUser,
                                role: e.target.value as AdminRole,
                              })
                            }
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="operador">Operador (Pedidos, Produtos e Categorias)</option>
                            <option value="admin">Administrador (Acesso total + Usuários)</option>
                          </select>
                        </div>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={editingUser.active}
                          onChange={(e) =>
                            setEditingUser({ ...editingUser, active: e.target.checked })
                          }
                        />
                        <span>Usuário ativo (pode acessar o painel /adm-site)</span>
                      </label>

                      {userError && (
                        <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
                          {userError}
                        </p>
                      )}

                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingUser(null);
                            setIsCreatingUser(false);
                            setUserError(null);
                          }}
                          className="px-4 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={userSaveLoading}
                          className="px-5 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl cursor-pointer disabled:opacity-60"
                        >
                          {userSaveLoading ? 'Salvando...' : 'Salvar Usuário'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">
                            Gerenciar Usuários do Painel
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Cadastre operadores e administradores para acessar o /adm-site.
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-500">
                            Origem:{' '}
                            <strong>
                              {usersSource === 'mysql' ? 'MySQL Hostinger' : 'Memória local'}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={openNewUserForm}
                            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Novo Usuário</span>
                          </button>
                        </div>
                      </div>

                      {userError && (
                        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800">
                          {userError}
                        </div>
                      )}

                      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                        <div className="divide-y divide-slate-100">
                          {envAdminEmail && (
                            <div className="p-4 bg-emerald-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Shield className="w-4 h-4 text-emerald-700" />
                                  <span className="text-xs font-bold text-slate-900">
                                    Administrador Principal
                                  </span>
                                  <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-900 border border-emerald-200 rounded">
                                    Configurado via .env / Secrets
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-600 pl-6">
                                  Login: <strong>{envAdminEmail}</strong>
                                </p>
                              </div>
                              <span className="text-[11px] font-semibold text-slate-500 self-end sm:self-center">
                                Gerenciado no servidor
                              </span>
                            </div>
                          )}

                          {usersLoading ? (
                            <div className="p-8 text-center text-xs text-slate-500">
                              Carregando usuários...
                            </div>
                          ) : users.length === 0 ? (
                            <div className="p-8 text-center text-xs text-slate-500">
                              Nenhum usuário adicional cadastrado. Clique em <strong>Novo Usuário</strong> para adicionar operadores ou outros administradores.
                            </div>
                          ) : (
                            users.map((u) => {
                              const isSelf =
                                u.email.toLowerCase() === adminEmail.trim().toLowerCase();
                              return (
                                <div
                                  key={u.id}
                                  className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                                    u.active ? 'hover:bg-slate-50' : 'bg-slate-100/80 opacity-75'
                                  }`}
                                >
                                  <div className="space-y-0.5 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-xs font-bold text-slate-900">
                                        {u.name}
                                      </span>
                                      <span
                                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                                          u.role === 'admin'
                                            ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                            : 'bg-slate-100 text-slate-700 border-slate-200'
                                        }`}
                                      >
                                        {u.role === 'admin' ? 'Administrador' : 'Operador'}
                                      </span>
                                      {isSelf && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-100 text-amber-900 rounded">
                                          Você
                                        </span>
                                      )}
                                      {!u.active && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 bg-rose-100 text-rose-800 rounded">
                                          Inativo
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-slate-500">
                                      Login: <strong>{u.email}</strong>
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                    <button
                                      type="button"
                                      disabled={togglingUserId === u.id || isSelf}
                                      onClick={() => handleToggleUserActive(u)}
                                      className={`px-3 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1.5 border cursor-pointer transition-colors disabled:opacity-50 ${
                                        u.active
                                          ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                                          : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200'
                                      }`}
                                    >
                                      <Power className="w-3.5 h-3.5" />
                                      <span>{u.active ? 'Ativo' : 'Inativo'}</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => openEditUserForm(u)}
                                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span>Editar</span>
                                    </button>

                                    <button
                                      type="button"
                                      disabled={isSelf}
                                      onClick={() => handleDeleteUser(u)}
                                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-200 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                      title={
                                        isSelf
                                          ? 'Não é possível excluir o usuário conectado'
                                          : 'Excluir usuário'
                                      }
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
