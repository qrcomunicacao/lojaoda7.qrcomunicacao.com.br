import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { ShoppingCart, Sparkles, Filter, ChevronRight, FileText, Phone, Check } from 'lucide-react';
import { Header } from './components/Header';
import { HeroBanner } from './components/HeroBanner';
import { CategoryFilter } from './components/CategoryFilter';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { PdfViewerModal } from './components/PdfViewerModal';
import { OrderSuccessModal } from './components/OrderSuccessModal';
import { AdminModal } from './components/AdminModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { ALL_PRODUCTS } from './data/products';
import { CATEGORIES, STORE_INFO } from './data/categories';
import { Product, ProductVariant, CartItem, DeliveryDetails, CategoryId, CategoryInfo } from './types/catalog';
import { formatCurrency, generateWhatsAppOrderMessage, generateWhatsAppOrderUrl } from './utils/whatsapp';

const DEFAULT_DELIVERY: DeliveryDetails = {
  customerName: '',
  condoName: '',
  houseOrApt: '',
  phone: '',
  addressRef: '',
  paymentMethod: 'pix',
  observations: '',
};

export default function App() {
  // Local storage initialization for cart and delivery details
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('lojao7_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [deliveryDetails, setDeliveryDetails] = useState<DeliveryDetails>(() => {
    try {
      const saved = localStorage.getItem('lojao7_delivery');
      return saved ? { ...DEFAULT_DELIVERY, ...JSON.parse(saved) } : DEFAULT_DELIVERY;
    } catch {
      return DEFAULT_DELIVERY;
    }
  });

  const [selectedCategory, setSelectedCategory] = useState<CategoryId | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('code-asc');

  // Catalog state loaded from backend (MySQL Hostinger or local fallback)
  const [products, setProducts] = useState<Product[]>(ALL_PRODUCTS);
  const [categories, setCategories] = useState<CategoryInfo[]>(CATEGORIES);

  // Modals state
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [pdfPage, setPdfPage] = useState(1);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const isAdminPath = () =>
    typeof window !== 'undefined' &&
    window.location.pathname.replace(/\/+$/, '').toLowerCase() === '/adm-site';

  const [isAdminOpen, setIsAdminOpen] = useState<boolean>(isAdminPath);
  const [lastOrderTotal, setLastOrderTotal] = useState(0);
  const [lastOrderItemCount, setLastOrderItemCount] = useState(0);
  const [copiedSuccess, setCopiedSuccess] = useState(false);

  useEffect(() => {
    const handlePopState = () => {
      setIsAdminOpen(isAdminPath());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleOpenAdmin = useCallback(() => {
    setIsAdminOpen(true);
    if (typeof window !== 'undefined' && !isAdminPath()) {
      window.history.pushState({}, '', '/adm-site');
    }
  }, []);

  const handleCloseAdmin = useCallback(() => {
    setIsAdminOpen(false);
    if (typeof window !== 'undefined' && isAdminPath()) {
      window.history.pushState({}, '', '/');
    }
  }, []);

  const loadCatalog = useCallback(async () => {
    try {
      const [prodRes, catRes] = await Promise.all([
        fetch('/api/products'),
        fetch('/api/categories'),
      ]);
      if (prodRes.ok) {
        const data = (await prodRes.json()) as { products?: Product[] };
        if (Array.isArray(data.products)) {
          setProducts(data.products);
        }
      }
      if (catRes.ok) {
        const data = (await catRes.json()) as { categories?: CategoryInfo[] };
        if (Array.isArray(data.categories)) {
          setCategories(data.categories);
        }
      }
    } catch {
      // Fallback to local ALL_PRODUCTS / CATEGORIES already initialized
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // Sync cart to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('lojao7_cart', JSON.stringify(cart));
    } catch (e) {
      console.error('Failed to save cart to localStorage', e);
    }
  }, [cart]);

  // Sync delivery details to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('lojao7_delivery', JSON.stringify(deliveryDetails));
    } catch (e) {
      console.error('Failed to save delivery details', e);
    }
  }, [deliveryDetails]);

  // Cart Totals
  const cartTotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.variant.price * item.quantity, 0);
  }, [cart]);

  const cartCount = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.quantity, 0);
  }, [cart]);

  // Category counts (including child subcategories in parent totals)
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    products.forEach((p) => {
      counts[p.category] = (counts[p.category] || 0) + 1;
    });
    const aggregated: Record<string, number> = { ...counts };
    categories.forEach((cat) => {
      if (!cat.parentId) {
        const children = categories.filter((sub) => sub.parentId === cat.id);
        if (children.length > 0) {
          aggregated[cat.id] =
            (counts[cat.id] || 0) +
            children.reduce((sum, sub) => sum + (counts[sub.id] || 0), 0);
        }
      }
    });
    return aggregated;
  }, [products, categories]);

  // Filtered & Sorted products
  const filteredProducts = useMemo(() => {
    let result = products;

    // Filter by category (or parent category + its subcategories)
    if (selectedCategory) {
      const childIds = categories
        .filter((c) => c.parentId === selectedCategory)
        .map((c) => c.id);
      if (childIds.length > 0) {
        result = result.filter(
          (p) => p.category === selectedCategory || childIds.includes(p.category)
        );
      } else {
        result = result.filter((p) => p.category === selectedCategory);
      }
    }

    // Filter by search query (Code, Name, Fragrance, Description)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter((p) => {
        const matchesCode = p.code.toLowerCase().includes(q) || p.codeNumber.toString().includes(q);
        const matchesName = p.name.toLowerCase().includes(q);
        const matchesDesc = p.description?.toLowerCase().includes(q);
        const matchesFragrance = p.fragrances?.some((f) => f.toLowerCase().includes(q));
        const matchesVariant = p.variants.some((v) => v.label.toLowerCase().includes(q));
        return matchesCode || matchesName || matchesDesc || matchesFragrance || matchesVariant;
      });
    }

    // Sort
    return [...result].sort((a, b) => {
      if (sortBy === 'code-asc') {
        return a.codeNumber - b.codeNumber;
      }
      if (sortBy === 'featured') {
        if (a.featured && !b.featured) return -1;
        if (!a.featured && b.featured) return 1;
        return a.codeNumber - b.codeNumber;
      }
      if (sortBy === 'price-asc') {
        return a.variants[0].price - b.variants[0].price;
      }
      if (sortBy === 'price-desc') {
        return b.variants[0].price - a.variants[0].price;
      }
      if (sortBy === 'name-asc') {
        return a.name.localeCompare(b.name, 'pt-BR');
      }
      return 0;
    });
  }, [products, categories, selectedCategory, searchQuery, sortBy]);

  const handleSelectCategoryAndScroll = useCallback((id: CategoryId | null) => {
    setSelectedCategory(id);
    requestAnimationFrame(() => {
      const el = document.getElementById('catalogo-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }, []);

  const handleLogoResetToTop = useCallback(() => {
    setSelectedCategory(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Cart operations
  const handleAddToCart = (
    product: Product,
    variant: ProductVariant,
    quantity: number,
    fragrance?: string,
    color?: string
  ) => {
    const cartItemId = `${product.id}_${variant.id}_${fragrance || 'none'}_${color || 'none'}`;

    setCart((prev) => {
      const existingIndex = prev.findIndex((item) => item.cartItemId === cartItemId);
      if (existingIndex >= 0) {
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: updated[existingIndex].quantity + quantity,
        };
        return updated;
      } else {
        return [
          ...prev,
          {
            cartItemId,
            productId: product.id,
            code: product.code,
            name: product.name,
            category: product.category,
            variant,
            fragrance,
            color,
            quantity,
            imageUrl: product.imageUrl,
          },
        ];
      }
    });
  };

  const handleUpdateQuantity = (cartItemId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      handleRemoveItem(cartItemId);
      return;
    }
    setCart((prev) =>
      prev.map((item) => (item.cartItemId === cartItemId ? { ...item, quantity: newQuantity } : item))
    );
  };

  const handleRemoveItem = (cartItemId: string) => {
    setCart((prev) => prev.filter((item) => item.cartItemId !== cartItemId));
  };

  const handleClearCart = () => {
    if (window.confirm('Deseja realmente limpar todos os itens do seu pedido?')) {
      setCart([]);
    }
  };

  const handleOrderCompleted = () => {
    setLastOrderTotal(cartTotal);
    setLastOrderItemCount(cartCount);
    setIsCartOpen(false);
    setIsSuccessModalOpen(true);
  };

  const handleReopenWhatsApp = () => {
    const url = generateWhatsAppOrderUrl(cart, deliveryDetails);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopySummary = () => {
    const msg = generateWhatsAppOrderMessage(cart, deliveryDetails);
    navigator.clipboard.writeText(msg);
    setCopiedSuccess(true);
    setTimeout(() => setCopiedSuccess(false), 2000);
  };

  const handleOpenPdfPage = (pageNumber: number) => {
    setPdfPage(pageNumber);
    setIsPdfModalOpen(true);
  };

  const currentCategoryInfo = useMemo(() => {
    return categories.find((c) => c.id === selectedCategory) || null;
  }, [categories, selectedCategory]);

  const parentCategoryInfo = useMemo(() => {
    if (!currentCategoryInfo?.parentId) return null;
    return categories.find((c) => c.id === currentCategoryInfo.parentId) || null;
  }, [categories, currentCategoryInfo]);

  if (isAdminOpen) {
    return (
      <ErrorBoundary
        fallbackTitle="Erro ao abrir o Painel Administrativo"
        onReset={handleCloseAdmin}
      >
        <AdminModal
          isOpen={isAdminOpen}
          onClose={handleCloseAdmin}
          onCatalogUpdated={loadCatalog}
        />
      </ErrorBoundary>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900 antialiased selection:bg-emerald-100 selection:text-emerald-900">
      {/* Top Header */}
      <Header
        categories={categories}
        selectedCategory={selectedCategory}
        cartCount={cartCount}
        cartTotal={cartTotal}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenPdf={() => handleOpenPdfPage(1)}
        onSelectCategory={handleSelectCategoryAndScroll}
        onLogoClick={handleLogoResetToTop}
      />

      {/* Main Content */}
      <main className="flex-1 pb-24 md:pb-16">
        {/* Hero Section */}
        <HeroBanner
          onOpenPdf={() => handleOpenPdfPage(1)}
          onExploreClick={() => {
            const el = document.getElementById('catalogo-section');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        />

        {/* Catalog Section Anchor */}
        <section id="catalogo-section" className="scroll-mt-24 md:scroll-mt-36">
          {/* Sticky Category Bar and Search */}
          <CategoryFilter
            categories={categories}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            sortBy={sortBy}
            onSortChange={setSortBy}
            categoryCounts={categoryCounts}
            totalProductsCount={products.length}
          />

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
            {/* Active Category Header or Search Result Status */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 brand-font flex flex-wrap items-center gap-2">
                  {parentCategoryInfo && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory(parentCategoryInfo.id)}
                      className="text-sm font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                    >
                      {parentCategoryInfo.name} &rsaquo;
                    </button>
                  )}
                  <span>{currentCategoryInfo ? currentCategoryInfo.name : 'Todos os Produtos'}</span>
                  <span className="text-sm font-normal text-slate-500 tabular-nums">
                    ({filteredProducts.length} itens encontrados)
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {currentCategoryInfo
                    ? `${currentCategoryInfo.description} • Páginas ${currentCategoryInfo.pageRange} do catálogo impresso`
                    : 'Escolha pelo código, selecione as quantidades e variações e envie o pedido no WhatsApp.'}
                </p>
              </div>

              {selectedCategory && (
                <button
                  onClick={() => setSelectedCategory(null)}
                  className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 flex items-center gap-1 self-start sm:self-auto cursor-pointer"
                >
                  <span>Ver todas as categorias</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Products Grid */}
            {filteredProducts.length === 0 ? (
              <div className="py-16 text-center space-y-3 bg-white rounded-2xl border border-slate-200 p-8 shadow-xs">
                <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mx-auto">
                  <Filter className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-800">
                  Nenhum produto encontrado
                </h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Não encontramos nenhum item correspondente a "{searchQuery}". Tente buscar pelo código (ex: 006), pelo nome geral ou limpe o filtro.
                </p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory(null);
                  }}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  Limpar Busca e Filtros
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onAddToCart={handleAddToCart}
                    onQuickView={(p) => setQuickViewProduct(p)}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Condominium Information Callout Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12 mb-8">
          <div className="bg-gradient-to-r from-emerald-900 to-teal-900 rounded-3xl p-6 sm:p-10 text-white shadow-xl relative overflow-hidden">
            <div className="absolute right-0 top-0 w-80 h-80 rounded-full bg-emerald-400/10 blur-3xl pointer-events-none" />

            <div className="relative z-10 max-w-2xl space-y-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 bg-amber-400/20 px-3 py-1 rounded-md border border-amber-300/30">
                Atendimento Exclusivo para Condomínios
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white brand-font">
                Menos uma ida ao supermercado.
              </h2>
              <p className="text-sm text-emerald-100 leading-relaxed">
                Você não precisa carregar galões pesados nem perder tempo em filas. Fazemos entregas semanais programadas em residenciais e condomínios de Araraquara/SP.
              </p>

              <div className="pt-2 flex flex-wrap gap-4 items-center">
                <button
                  onClick={() => setIsCartOpen(true)}
                  className="px-5 py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
                >
                  Concluir Pedido com Itens Selecionados
                </button>
                <a
                  href={`https://wa.me/${STORE_INFO.whatsappRaw}?text=${encodeURIComponent('Olá! Gostaria de consultar os dias de entrega no meu condomínio.')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-3 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs rounded-xl border border-white/20 transition-all flex items-center gap-2"
                >
                  <Phone className="w-4 h-4 text-emerald-400" />
                  <span>Dúvidas? Fale Conosco: {STORE_INFO.whatsappDisplay}</span>
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Floating Bottom Bar for Mobile / Tablet Viewports when Cart has Items */}
      {cartCount > 0 && (
        <div className="md:hidden fixed bottom-3 left-3 right-3 z-40 animate-in slide-in-from-bottom duration-200">
          <button
            onClick={() => setIsCartOpen(true)}
            className="w-full bg-slate-900 text-white p-3.5 rounded-2xl shadow-2xl flex items-center justify-between border border-slate-700 cursor-pointer active:scale-98 transition-transform"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center relative">
                <ShoppingCart className="w-5 h-5 text-white" />
                <span className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white text-[10px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                  {cartCount}
                </span>
              </div>
              <div className="text-left">
                <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                  Ver Pedido ({cartCount} {cartCount === 1 ? 'item' : 'itens'})
                </div>
                <div className="text-base font-extrabold text-amber-400 tabular-nums">
                  {formatCurrency(cartTotal)}
                </div>
              </div>
            </div>

            <div className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-xl text-xs font-bold text-white shadow-xs">
              Finalizar &gt;
            </div>
          </button>
        </div>
      )}

      {/* Modals */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        deliveryDetails={deliveryDetails}
        onUpdateDeliveryDetails={setDeliveryDetails}
        onOrderCompleted={handleOrderCompleted}
      />

      <ProductDetailModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
        onAddToCart={handleAddToCart}
        onOpenPdfPage={handleOpenPdfPage}
      />

      <PdfViewerModal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        initialPage={pdfPage}
      />

      <OrderSuccessModal
        isOpen={isSuccessModalOpen}
        onClose={() => setIsSuccessModalOpen(false)}
        orderTotal={lastOrderTotal}
        itemCount={lastOrderItemCount}
        onReopenWhatsApp={handleReopenWhatsApp}
        onCopySummary={handleCopySummary}
        copied={copiedSuccess}
      />

      {/* Footer */}
      <Footer
        categories={categories}
        onOpenPdf={() => handleOpenPdfPage(1)}
        onOpenAdmin={handleOpenAdmin}
        onSelectCategory={(id) => {
          setSelectedCategory(id as CategoryId | null);
          const el = document.getElementById('catalogo-section');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }}
      />
    </div>
  );
}
