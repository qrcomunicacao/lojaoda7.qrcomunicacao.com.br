import React, { useState } from 'react';
import {
  X,
  Trash2,
  Plus,
  Minus,
  Send,
  Copy,
  Check,
  ShoppingBag,
  MapPin,
  CreditCard,
  User,
  Phone,
  FileText,
  AlertCircle,
  Building,
} from 'lucide-react';
import { CartItem, DeliveryDetails } from '../types/catalog';
import { STORE_INFO } from '../data/categories';
import {
  formatCurrency,
  generateWhatsAppOrderMessage,
  generateWhatsAppOrderUrl,
} from '../utils/whatsapp';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (cartItemId: string, newQuantity: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onClearCart: () => void;
  deliveryDetails: DeliveryDetails;
  onUpdateDeliveryDetails: (details: DeliveryDetails) => void;
  onOrderCompleted: () => void;
}

const COMMON_CONDOMINIUMS = [
  'Residencial Damha I',
  'Residencial Damha II',
  'Residencial Damha III',
  'Village Damha',
  'Buona Vita Araraquara',
  'Portal das Tipuanas',
  'Residencial Flamboyants',
  'Bosque da Saúde',
  'Residencial Lupo',
  'Residencial Salto Grande',
  'Jardim Botânico',
  'Residencial Bella Città',
];

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  deliveryDetails,
  onUpdateDeliveryDetails,
  onOrderCompleted,
}) => {
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [formErrors, setFormErrors] = useState<string[]>([]);

  if (!isOpen) return null;

  const totalAmount = items.reduce(
    (sum, item) => sum + item.variant.price * item.quantity,
    0
  );
  const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);

  const handleInputChange = (field: keyof DeliveryDetails, value: string) => {
    onUpdateDeliveryDetails({
      ...deliveryDetails,
      [field]: value,
    });
  };

  const handleCopyMessage = () => {
    const message = generateWhatsAppOrderMessage(items, deliveryDetails);
    navigator.clipboard.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const validateAndSendWhatsApp = () => {
    const errors: string[] = [];
    if (!deliveryDetails.customerName.trim()) {
      errors.push('Informe seu nome para facilitar a identificação');
    }
    if (!deliveryDetails.condoName.trim()) {
      errors.push('Informe o nome do seu condomínio');
    }
    if (!deliveryDetails.houseOrApt.trim()) {
      errors.push('Informe o número da casa, bloco ou apartamento');
    }

    if (errors.length > 0) {
      setFormErrors(errors);
      return;
    }

    setFormErrors([]);

    // Registra o pedido no banco MySQL em paralelo sem bloquear o gesto do usuário para o popup do WhatsApp
    fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        customerName: deliveryDetails.customerName.trim(),
        condoName: deliveryDetails.condoName.trim(),
        houseOrApt: deliveryDetails.houseOrApt.trim(),
        phone: deliveryDetails.phone.trim(),
        addressRef: deliveryDetails.addressRef?.trim() || '',
        paymentMethod: deliveryDetails.paymentMethod,
        observations: deliveryDetails.observations?.trim() || '',
        items: items.map((item) => ({
          productId: item.productId,
          variantId: item.variant.id,
          quantity: item.quantity,
          fragrance: item.fragrance,
          color: item.color,
        })),
      }),
    }).catch(() => {
      // Mantém fluxo do WhatsApp funcionando normalmente mesmo se o banco ainda não estiver configurado
    });

    const whatsappUrl = generateWhatsAppOrderUrl(items, deliveryDetails);
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    onOrderCompleted();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col justify-between overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold text-white brand-font leading-none">
                Seu Pedido • Lojão da 7
              </h2>
              <span className="text-[11px] text-slate-300">
                {items.length === 0 ? 'Nenhum item' : `${totalUnits} itens selecionados`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                onClick={onClearCart}
                className="text-xs text-rose-300 hover:text-rose-100 px-2 py-1 hover:bg-white/10 rounded-md transition-colors"
                title="Esvaziar carrinho"
              >
                Limpar
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              title="Fechar carrinho"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        {items.length === 0 ? (
          <div className="p-8 flex-1 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
              <ShoppingBag className="w-10 h-10" />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 text-lg">Seu pedido está vazio</h3>
              <p className="text-xs text-slate-500 max-w-xs mt-1 leading-relaxed">
                Navegue pelo catálogo do condomínio, escolha os tamanhos e fragrâncias e adicione ao pedido.
              </p>
            </div>
            <button
              onClick={onClose}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              Explorar Produtos do Catálogo
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            {/* Items List */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500 font-semibold uppercase tracking-wider">
                <span>Itens Selecionados</span>
                <span>Subtotal</span>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                {items.map((item) => {
                  const itemSubtotal = item.variant.price * item.quantity;
                  return (
                    <div key={item.cartItemId} className="p-3.5 flex items-start gap-3 hover:bg-slate-50/60 transition-colors">
                      {/* Product Thumbnail or Code Tag */}
                      <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200/80 p-1 flex items-center justify-center shrink-0 overflow-hidden relative">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <span className="px-1 py-0.5 bg-amber-400 text-slate-900 font-extrabold text-[9px] rounded-xs">
                            {item.code}
                          </span>
                        )}
                        <span className="absolute bottom-0 right-0 bg-slate-900/80 text-white text-[8px] font-bold px-1 rounded-tl-xs">
                          {item.code.replace('CÓD. ', '')}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-bold text-slate-900 leading-snug truncate">
                          {item.name}
                        </h4>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap gap-x-2">
                          <span>{item.variant.label}</span>
                          {item.fragrance && (
                            <span className="text-emerald-700 font-medium">
                              • Aroma: {item.fragrance}
                            </span>
                          )}
                          {item.color && (
                            <span className="text-slate-600">• Cor: {item.color}</span>
                          )}
                        </div>

                        {/* Stepper & Price */}
                        <div className="flex items-center justify-between mt-2 pt-1">
                          <div className="flex items-center bg-slate-100 rounded-md p-0.5 border border-slate-200">
                            <button
                              onClick={() => onUpdateQuantity(item.cartItemId, item.quantity - 1)}
                              className="w-6 h-6 flex items-center justify-center text-slate-600 hover:bg-white rounded-sm transition-colors"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-7 text-center text-xs font-bold text-slate-800 tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              onClick={() => onUpdateQuantity(item.cartItemId, item.quantity + 1)}
                              className="w-6 h-6 flex items-center justify-center text-slate-600 hover:bg-white rounded-sm transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="text-right">
                            <div className="text-xs font-bold text-slate-900 tabular-nums">
                              {formatCurrency(itemSubtotal)}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {item.quantity} × {formatCurrency(item.variant.price)}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Remove Button */}
                      <button
                        onClick={() => onRemoveItem(item.cartItemId)}
                        className="text-slate-400 hover:text-rose-600 p-1 rounded-md transition-colors"
                        title="Remover item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Condominium & Delivery Details */}
            <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                <MapPin className="w-4 h-4 text-emerald-700" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Dados de Entrega no Condomínio
                </h3>
              </div>

              {formErrors.length > 0 && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Por favor complete os dados para a entrega:</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                    {formErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Nome */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Seu Nome Completo *
                  </label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Ex: Ana Paula Silva"
                      value={deliveryDetails.customerName}
                      onChange={(e) => handleInputChange('customerName', e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-600 text-slate-900"
                    />
                  </div>
                </div>

                {/* WhatsApp */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Telefone / WhatsApp
                  </label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      placeholder="Ex: (16) 99876-5432"
                      value={deliveryDetails.phone}
                      onChange={(e) => handleInputChange('phone', e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-600 text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Condomínio Selection + Input */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Condomínio em Araraquara/SP *
                </label>
                <div className="space-y-1.5">
                  <div className="relative">
                    <Building className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Digite o nome do seu condomínio..."
                      value={deliveryDetails.condoName}
                      onChange={(e) => handleInputChange('condoName', e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-600 text-slate-900"
                    />
                  </div>

                  {/* Condos suggestions */}
                  <div className="flex flex-wrap gap-1 pt-1">
                    <span className="text-[10px] text-slate-400 self-center mr-1">Sugestões:</span>
                    {COMMON_CONDOMINIUMS.slice(0, 5).map((condo) => (
                      <button
                        key={condo}
                        type="button"
                        onClick={() => handleInputChange('condoName', condo)}
                        className={`text-[10px] px-2 py-0.5 rounded-md border transition-colors cursor-pointer ${
                          deliveryDetails.condoName === condo
                            ? 'bg-emerald-800 text-white border-emerald-800 font-semibold'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {condo}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Casa / Bloco / Apartamento */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Casa / Bloco / Apartamento *
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Casa 124 / Bloco B Apt 34"
                    value={deliveryDetails.houseOrApt}
                    onChange={(e) => handleInputChange('houseOrApt', e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-600 text-slate-900"
                  />
                </div>

                {/* Forma de Pagamento */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Forma de Pagamento na Entrega
                  </label>
                  <div className="relative">
                    <CreditCard className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <select
                      value={deliveryDetails.paymentMethod}
                      onChange={(e) => handleInputChange('paymentMethod', e.target.value as any)}
                      className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-600 text-slate-900 cursor-pointer"
                    >
                      <option value="pix">Pix na entrega</option>
                      <option value="cartao">Cartão (Débito/Crédito Maquininha)</option>
                      <option value="dinheiro">Dinheiro</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Observações */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Observações (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Pode deixar na portaria / Chamar no interfone"
                  value={deliveryDetails.observations || ''}
                  onChange={(e) => handleInputChange('observations', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-600 text-slate-900"
                />
              </div>
            </div>

            {/* Toggle WhatsApp Message Preview */}
            <div>
              <button
                type="button"
                onClick={() => setShowPreview(!showPreview)}
                className="w-full py-2 px-3 text-xs text-slate-600 hover:text-slate-900 font-medium flex items-center justify-between bg-slate-100 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{showPreview ? 'Ocultar prévia da mensagem' : 'Ver prévia da mensagem do WhatsApp'}</span>
                </span>
                <span className="text-[11px] text-emerald-700 font-semibold">
                  {showPreview ? 'Recolher ▲' : 'Visualizar ▼'}
                </span>
              </button>

              {showPreview && (
                <div className="mt-2 bg-[#e5ddd5]/30 p-3.5 rounded-xl border border-slate-200 text-xs font-mono whitespace-pre-wrap leading-relaxed text-slate-800 shadow-inner max-h-60 overflow-y-auto">
                  {generateWhatsAppOrderMessage(items, deliveryDetails)}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Drawer Footer / Sticky Action */}
        {items.length > 0 && (
          <div className="p-4 sm:p-6 bg-white border-t border-slate-200 shadow-lg space-y-3">
            {/* Subtotal line */}
            <div className="flex items-center justify-between text-slate-900">
              <div>
                <span className="text-xs text-slate-500 block">Total do Pedido ({totalUnits} itens)</span>
                <span className="text-2xl font-black tabular-nums text-slate-900">
                  {formatCurrency(totalAmount)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleCopyMessage}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                title="Copiar texto do pedido para a área de transferência"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copiado!' : 'Copiar Texto'}</span>
              </button>
            </div>

            {/* Big Send via WhatsApp CTA */}
            <button
              type="button"
              onClick={validateAndSendWhatsApp}
              className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-bold rounded-xl shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2.5 text-sm cursor-pointer group"
            >
              <Send className="w-4 h-4 text-white group-hover:translate-x-0.5 transition-transform" />
              <span>Enviar Pedido pelo WhatsApp • {STORE_INFO.whatsappDisplay}</span>
            </button>

            <p className="text-[11px] text-center text-slate-400">
              A loja recebe o resumo formatado com os códigos, quantidades e endereço do seu condomínio.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
