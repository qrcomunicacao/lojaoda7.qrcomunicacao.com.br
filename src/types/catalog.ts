export interface ProductVariant {
  id: string;
  label: string;
  price: number;
}

export interface Product {
  id: string;
  code: string; // e.g. "CÓD. 001"
  codeNumber: number;
  name: string;
  category: CategoryId;
  variants: ProductVariant[];
  fragrances?: string[];
  colors?: string[];
  description?: string;
  highlight?: string;
  page: number;
  featured?: boolean;
  imageUrl?: string;
}

export type CategoryId =
  | 'limpeza-casa'
  | 'pisos-especifica'
  | 'roupas-lavanderia'
  | 'perfumes-cuidados'
  | 'mops-acessorios'
  | 'panos-escovas-esponjas'
  | 'sacos-lixo'
  | 'piscina';

export interface CategoryInfo {
  id: CategoryId;
  name: string;
  shortName: string;
  description: string;
  pageRange: string;
  iconName: string;
  badgeColor: string;
}

export interface CartItem {
  cartItemId: string; // unique item in cart (productId + variantId + fragrance + color)
  productId: string;
  code: string;
  name: string;
  category: CategoryId;
  variant: ProductVariant;
  fragrance?: string;
  color?: string;
  quantity: number;
  imageUrl?: string;
}

export interface DeliveryDetails {
  customerName: string;
  condoName: string;
  houseOrApt: string;
  phone: string;
  addressRef?: string;
  paymentMethod: 'pix' | 'cartao' | 'dinheiro';
  observations?: string;
}
