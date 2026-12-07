import { CartItem, DeliveryDetails, Product, ProductVariant } from '../types/catalog';
import { STORE_INFO } from '../data/categories';

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(amount);
}

export function cleanPhoneNumber(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function generateWhatsAppOrderMessage(
  items: CartItem[],
  details: DeliveryDetails,
  customStoreName = STORE_INFO.name
): string {
  const total = items.reduce((sum, item) => sum + item.variant.price * item.quantity, 0);
  const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);

  const paymentLabels: Record<string, string> = {
    pix: 'Pix na entrega',
    cartao: 'Cartão de Débito/Crédito (Levar maquininha)',
    dinheiro: 'Dinheiro',
  };

  const lines: string[] = [
    `*NOVO PEDIDO - ${customStoreName.toUpperCase()}* 🛒`,
    `_A Loja Vai Até o Seu Condomínio • Araraquara/SP_`,
    `----------------------------------`,
    `👤 *Cliente:* ${details.customerName || 'Não informado'}`,
    `📱 *Contato:* ${details.phone || 'Pelo WhatsApp'}`,
    `🏢 *Condomínio:* ${details.condoName || 'A combinar'}`,
    `🚪 *Casa/Apto:* ${details.houseOrApt || 'A combinar'}`,
  ];

  if (details.addressRef?.trim()) {
    lines.push(`📍 *Referência:* ${details.addressRef.trim()}`);
  }

  lines.push(`💳 *Forma de pagamento:* ${paymentLabels[details.paymentMethod] || details.paymentMethod}`);

  if (details.observations?.trim()) {
    lines.push(`📝 *Observações:* ${details.observations.trim()}`);
  }

  lines.push(`----------------------------------`);
  lines.push(`📦 *ITENS DO PEDIDO (${totalUnits} un):*`);
  lines.push('');

  items.forEach((item, index) => {
    const itemSubtotal = item.variant.price * item.quantity;
    lines.push(`${index + 1}. *[${item.code}] ${item.name}*`);
    lines.push(`   • Variação: ${item.variant.label}`);
    if (item.fragrance) {
      lines.push(`   • Fragrância: ${item.fragrance}`);
    }
    if (item.color) {
      lines.push(`   • Cor: ${item.color}`);
    }
    lines.push(`   • Qtd: ${item.quantity}x ${formatCurrency(item.variant.price)} = *${formatCurrency(itemSubtotal)}*`);
    lines.push('');
  });

  lines.push(`----------------------------------`);
  lines.push(`💰 *TOTAL DO PEDIDO: ${formatCurrency(total)}*`);
  lines.push(`🚚 *Entrega:* Semanal programada no condomínio`);
  lines.push(`----------------------------------`);
  lines.push(`_Pedido gerado pelo Catálogo Digital do Lojão da 7._`);
  lines.push(`_Por favor, confirmem o recebimento e o dia da entrega! Obrigado!_`);

  return lines.join('\n');
}

export function generateWhatsAppOrderUrl(
  items: CartItem[],
  details: DeliveryDetails,
  storePhone = STORE_INFO.whatsappRaw
): string {
  const message = generateWhatsAppOrderMessage(items, details);
  const cleanPhone = cleanPhoneNumber(storePhone);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function generateSingleProductWhatsAppUrl(
  product: Product,
  variant: ProductVariant,
  fragrance?: string,
  color?: string,
  storePhone = STORE_INFO.whatsappRaw
): string {
  const cleanPhone = cleanPhoneNumber(storePhone);
  let text = `Olá! Vi no Catálogo Digital do *Lojão da 7* o item:\n\n*${product.code} - ${product.name}*\n• Variação: ${variant.label} (${formatCurrency(variant.price)})`;
  if (fragrance) {
    text += `\n• Fragrância: ${fragrance}`;
  }
  if (color) {
    text += `\n• Cor: ${color}`;
  }
  text += `\n\nGostaria de tirar uma dúvida e verificar a entrega no meu condomínio em Araraquara!`;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}
