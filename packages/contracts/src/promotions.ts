import { z } from 'zod';

export const promotionStatusSchema = z.enum(['DRAFT', 'PUBLISHED', 'EXPIRED']);
export type PromotionStatus = z.infer<typeof promotionStatusSchema>;

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use apenas letras, números e hífens.');

const httpUrl = z
  .string()
  .trim()
  .url()
  .max(2048)
  .refine((value) => /^https?:\/\//i.test(value), 'A URL precisa começar com http:// ou https://.');

const optionalHttpUrl = z.union([httpUrl, z.literal('')]).optional().transform((value) => value || undefined);

export const affiliateLinkInputSchema = z.object({
  label: z.string().trim().min(2).max(120),
  url: httpUrl,
  network: z.string().trim().max(80).optional(),
});
export type AffiliateLinkInput = z.infer<typeof affiliateLinkInputSchema>;

export const promoCategoryInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: slugSchema.optional(),
  description: z.string().trim().max(600).optional(),
});
export type PromoCategoryInput = z.infer<typeof promoCategoryInputSchema>;

export const promoProductInputSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: slugSchema.optional(),
  categoryId: z.string().min(1),
  affiliateLinkId: z.string().min(1),
  imageUrl: optionalHttpUrl,
  description: z.string().trim().max(1200).optional(),
});
export type PromoProductInput = z.infer<typeof promoProductInputSchema>;

export const promotionInputSchema = z
  .object({
    title: z.string().trim().min(2).max(160),
    slug: slugSchema.optional(),
    description: z.string().trim().max(2000).default(''),
    currentPriceCents: z.number().int().nonnegative(),
    originalPriceCents: z.number().int().nonnegative().optional(),
    discountPercent: z.number().int().min(0).max(100).optional(),
    couponCode: z.string().trim().max(40).optional(),
    status: promotionStatusSchema.default('DRAFT'),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    productId: z.string().min(1),
    overridePriceCents: z.number().int().nonnegative().optional(),
    overrideUrl: optionalHttpUrl,
  })
  .refine((value) => value.endsAt > value.startsAt, {
    message: 'O fim precisa ser depois do início.',
    path: ['endsAt'],
  });
export type PromotionInput = z.infer<typeof promotionInputSchema>;

export const promotionUpdateSchema = promotionInputSchema.innerType().partial().refine(
  (value) => !value.startsAt || !value.endsAt || value.endsAt > value.startsAt,
  { message: 'O fim precisa ser depois do início.', path: ['endsAt'] },
);
export type PromotionUpdate = z.infer<typeof promotionUpdateSchema>;

export const panelLoginSchema = z.object({
  password: z.string().min(1).max(200),
});

export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function discountFromPrices(currentPriceCents: number, originalPriceCents?: number): number {
  if (!originalPriceCents || originalPriceCents <= currentPriceCents) return 0;
  return Math.round(((originalPriceCents - currentPriceCents) / originalPriceCents) * 100);
}
