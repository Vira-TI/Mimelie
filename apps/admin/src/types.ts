export type AffiliateLink = {
  id: string;
  label: string;
  url: string;
  network?: string;
  createdAt: string;
};

export type PromoCategory = {
  id: string;
  name: string;
  slug: string;
  description?: string;
};

export type PromoProduct = {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  affiliateLinkId: string;
  imageUrl?: string;
  description?: string;
};

export type PromotionStatus = "DRAFT" | "PUBLISHED" | "EXPIRED";

export type Promotion = {
  id: string;
  title: string;
  slug: string;
  description: string;
  currentPriceCents: number;
  originalPriceCents?: number;
  discountPercent: number;
  couponCode?: string;
  status: PromotionStatus;
  startsAt: string;
  endsAt: string;
  productId: string;
  overridePriceCents?: number;
  overrideUrl?: string;
  clicks: number;
  product?: { id: string; name: string } | null;
  category?: { id: string; name: string } | null;
  link?: { id: string; label: string; url: string } | null;
  publicUrl?: string;
};

export type StoreCategory = {
  id: string;
  name: string;
  slug: string;
  position: number;
};

export type StoreVariant = {
  id?: string;
  name: string;
  sku: string;
  priceCents: number;
  compareAtCents?: number;
  stock: number;
  active: boolean;
};

export type StoreProduct = {
  id: string;
  name: string;
  slug: string;
  shortDescription: string;
  description?: string;
  categoryId: string;
  category: string;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  images: Array<{ key: string; alt: string }>;
  variants: StoreVariant[];
  publishedAt?: string;
};

export type Order = {
  id: string;
  number: string;
  status: string;
  currency: string;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  customerEmail: string;
  customerName: string;
  customerPhone: string;
  createdAt: string;
  items: Array<{ id: string; sku: string; name: string; quantity: number; unitPrice: number; total: number }>;
  payment: { method: string; status: string; amount: number; paidAt: string | null; pix: unknown };
  shipment: { status: string; service: string; trackingCode?: string; shippedAt?: string };
};

export type Overview = {
  promotions: number;
  published: number;
  products: number;
  categories: number;
  links: number;
  orders: number;
  pendingOrders: number;
  subscribers: number;
};
