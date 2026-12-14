import type {
  PromotionStatus,
} from "@mimelie/contracts";

export type Timestamps = {
  createdAt: Date;
  updatedAt: Date;
};

export type AffiliateLink = Timestamps & {
  id: string;
  label: string;
  url: string;
  network?: string;
};

export type PromoCategory = Timestamps & {
  id: string;
  name: string;
  slug: string;
  description?: string;
};

export type PromoProduct = Timestamps & {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  affiliateLinkId: string;
  imageUrl?: string;
  description?: string;
};

export type Promotion = Timestamps & {
  id: string;
  title: string;
  slug: string;
  description: string;
  currentPriceCents: number;
  originalPriceCents?: number;
  discountPercent: number;
  couponCode?: string;
  status: PromotionStatus;
  startsAt: Date;
  endsAt: Date;
  productId: string;
  overridePriceCents?: number;
  overrideUrl?: string;
  clicks: number;
};

export type PublicPromotion = {
  id: string;
  slug: string;
  title: string;
  description: string;
  currentPriceCents: number;
  originalPriceCents?: number;
  discountPercent: number;
  couponCode?: string;
  status: PromotionStatus;
  startsAt: string;
  endsAt: string;
  product: { id: string; name: string; imageUrl?: string };
  category: { id: string; name: string; slug: string };
  linkLabel: string;
};

export type StoreCategory = Timestamps & {
  id: string;
  name: string;
  slug: string;
  position: number;
};

export type StoreVariant = {
  id: string;
  name: string;
  sku: string;
  priceCents: number;
  compareAtCents?: number;
  stock: number;
  active: boolean;
};

export type StoreImage = {
  key: string;
  alt: string;
};

export type StoreProductStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";

export type StoreProduct = Timestamps & {
  id: string;
  slug: string;
  name: string;
  shortDescription: string;
  description?: string;
  categoryId: string;
  status: StoreProductStatus;
  images: StoreImage[];
  variants: StoreVariant[];
  publishedAt?: Date;
};

export type OrderItem = {
  id: string;
  variantId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
};

export type OrderStatus =
  | "PENDING_PAYMENT"
  | "PAID"
  | "INVOICED"
  | "READY_TO_SHIP"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELED"
  | "REFUNDED";

export type PixPayload = {
  copyPaste: string;
  txid: string;
  amountCents: number;
};

export type OrderPayment = {
  method: "PIX";
  status: "PENDING" | "PAID" | "CANCELED";
  amountCents: number;
  idempotencyKey: string;
  accessTokenCiphertext?: string;
  pix?: PixPayload;
  paidAt?: Date;
};

export type OrderShipment = {
  status: "PENDING" | "SHIPPED" | "DELIVERED";
  service: string;
  trackingCode?: string;
  shippedAt?: Date;
};

export type Order = Timestamps & {
  id: string;
  number: string;
  accessTokenHash: string;
  customerEmail: string;
  customerName: string;
  customerPhone: string;
  status: OrderStatus;
  currency: "BRL";
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  shippingAddress: Record<string, unknown>;
  items: OrderItem[];
  payment: OrderPayment;
  shipment: OrderShipment;
};

export type NewsletterSubscriber = {
  id: string;
  email: string;
  status: "PENDING" | "CONFIRMED";
  createdAt: Date;
  confirmedAt?: Date;
};

export type ContentPost = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  status: "DRAFT" | "PUBLISHED";
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type Coupon = {
  id: string;
  code: string;
  kind: "PERCENT" | "FIXED";
  value: number;
  active: boolean;
  startsAt: Date;
  endsAt: Date;
  minimumCents: number;
  usageCount: number;
};

export type ShippingZone = Timestamps & {
  id: string;
  name: string;
  cepStart: string;
  cepEnd: string;
  priceCents: number;
  deadlineDays: number;
  freeAboveCents?: number | null;
  active: boolean;
};

export type Entity<T> = T & { _id: string };

export type Database = {
  affiliateLinks: import("mongodb").Collection<Entity<AffiliateLink>>;
  promoCategories: import("mongodb").Collection<Entity<PromoCategory>>;
  promoProducts: import("mongodb").Collection<Entity<PromoProduct>>;
  promotions: import("mongodb").Collection<Entity<Promotion>>;
  storeCategories: import("mongodb").Collection<Entity<StoreCategory>>;
  storeProducts: import("mongodb").Collection<Entity<StoreProduct>>;
  orders: import("mongodb").Collection<Entity<Order>>;
  newsletter: import("mongodb").Collection<Entity<NewsletterSubscriber>>;
  contentPosts: import("mongodb").Collection<Entity<ContentPost>>;
  coupons: import("mongodb").Collection<Entity<Coupon>>;
  shippingZones: import("mongodb").Collection<Entity<ShippingZone>>;
  counters: import("mongodb").Collection<{ _id: string; value: number }>;
};
