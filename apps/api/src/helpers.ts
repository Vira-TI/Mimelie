import type { Collection } from "mongodb";
import { slugify } from "@mimelie/contracts";
import type {
  AffiliateLink,
  PromoCategory,
  PromoProduct,
  Promotion,
  PublicPromotion,
} from "./types";
import { badRequest, notFound } from "./http";

export function newId(): string {
  return crypto.randomUUID();
}

export function slugBase(explicit: string | undefined, source: string): string {
  const value = (explicit ?? slugify(source)).trim();
  if (!value) throw badRequest("Informe um slug válido.");
  return value;
}

export function now(): Date {
  return new Date();
}

export async function uniqueSlug<T extends { slug: string; id: string }>(
  collection: Collection<T & { _id: string }>,
  desired: string,
  excludeId?: string,
): Promise<string> {
  let candidate = desired;
  let suffix = 1;
  for (;;) {
    const existing = await collection.findOne(
      { slug: candidate } as never,
      { projection: { _id: 1, id: 1 } },
    );
    if (!existing || existing.id === excludeId) return candidate;
    suffix += 1;
    const suffixText = `-${suffix}`;
    const base = desired
      .slice(0, Math.max(1, 80 - suffixText.length))
      .replace(/-+$/, "");
    candidate = `${base}${suffixText}`;
  }
}

export function withoutMongoId<T extends { _id: string }>(doc: T): Omit<T, "_id"> {
  const { _id: _ignored, ...rest } = doc;
  return rest;
}

export function effectivePriceCents(promotion: Promotion): number {
  return promotion.overridePriceCents ?? promotion.currentPriceCents;
}

export function promotionTargetUrl(promotion: Promotion, link: AffiliateLink): string {
  return promotion.overrideUrl ?? link.url;
}

export function toPublicPromotion(
  promotion: Promotion,
  product: PromoProduct | null,
  category: PromoCategory | null,
  link: AffiliateLink | null,
): PublicPromotion {
  return {
    id: promotion.id,
    slug: promotion.slug,
    title: promotion.title,
    description: promotion.description,
    currentPriceCents: effectivePriceCents(promotion),
    originalPriceCents: promotion.originalPriceCents,
    discountPercent: promotion.discountPercent,
    couponCode: promotion.couponCode,
    status: promotion.status,
    startsAt: promotion.startsAt.toISOString(),
    endsAt: promotion.endsAt.toISOString(),
    product: {
      id: product?.id ?? "",
      name: product?.name ?? "Produto",
      imageUrl: product?.imageUrl,
    },
    category: {
      id: category?.id ?? "",
      name: category?.name ?? "Sem categoria",
      slug: category?.slug ?? "sem-categoria",
    },
    linkLabel: link?.label ?? "Loja parceira",
  };
}

export function joinPromotions(
  promotions: Promotion[],
  products: Map<string, PromoProduct>,
  categories: Map<string, PromoCategory>,
  links: Map<string, AffiliateLink>,
): PublicPromotion[] {
  return promotions.map((promotion) =>
    toPublicPromotion(
      promotion,
      products.get(promotion.productId) ?? null,
      categories.get(products.get(promotion.productId)?.categoryId ?? "") ?? null,
      links.get(products.get(promotion.productId)?.affiliateLinkId ?? "") ?? null,
    ),
  );
}

export function requireFound<T>(value: T | null | undefined, message?: string): T {
  if (!value) throw notFound(message);
  return value;
}
