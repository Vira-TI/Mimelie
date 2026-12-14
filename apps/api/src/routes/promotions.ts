import { Elysia } from "elysia";
import { z } from "zod";
import {
  affiliateLinkInputSchema,
  discountFromPrices,
  promoCategoryInputSchema,
  promoProductInputSchema,
  promotionInputSchema,
  promotionUpdateSchema,
  slugify,
  type PromotionInput,
} from "@mimelie/contracts";
import type { AppConfig } from "../config";
import type {
  AffiliateLink,
  Database,
  PromoCategory,
  PromoProduct,
  Promotion,
} from "../types";
import { isAdminRequest } from "../auth";
import {
  ApiError,
  badRequest,
  conflict,
  notFound,
  parseQuery,
  readJson,
  unauthorized,
} from "../http";
import {
  effectivePriceCents,
  joinPromotions,
  newId,
  now,
  promotionTargetUrl,
  slugBase,
  toPublicPromotion,
  uniqueSlug,
  withoutMongoId,
} from "../helpers";

export type PromotionDeps = {
  db: Database;
  config: AppConfig;
};

const promotionQuery = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(120),
});

function requireAdmin(request: Request, config: AppConfig): void {
  if (!isAdminRequest(request, config)) throw unauthorized();
}

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function clientKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

function throttleLogin(request: Request): void {
  const key = clientKey(request);
  const entry = loginAttempts.get(key);
  if (!entry) return;
  if (entry.resetAt <= Date.now()) {
    loginAttempts.delete(key);
    return;
  }
  if (entry.count >= 10) {
    throw new ApiError(429, "Muitas tentativas. Tente novamente em 15 minutos.", "RATE_LIMITED");
  }
}

function registerFailure(request: Request): void {
  const key = clientKey(request);
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= Date.now()) {
    loginAttempts.set(key, { count: 1, resetAt: Date.now() + 15 * 60_000 });
    return;
  }
  entry.count += 1;
}

export async function expireOverdue(db: Database): Promise<void> {
  await db.promotions.updateMany(
    { status: "PUBLISHED", endsAt: { $lt: now() } },
    { $set: { status: "EXPIRED", updatedAt: now() } },
  );
}

async function loadPromotionContext(db: Database, promotions: Promotion[]) {
  const products = await db.promoProducts
    .find({ _id: { $in: promotions.map((item) => item.productId) } })
    .toArray();
  const categories = await db.promoCategories
    .find({ _id: { $in: products.map((item) => item.categoryId) } })
    .toArray();
  const links = await db.affiliateLinks
    .find({ _id: { $in: products.map((item) => item.affiliateLinkId) } })
    .toArray();
  return {
    products: new Map(products.map((item) => [item.id, item])),
    categories: new Map(categories.map((item) => [item.id, item])),
    links: new Map(links.map((item) => [item.id, item])),
  };
}

async function publicPromotions(deps: PromotionDeps, query: z.infer<typeof promotionQuery>) {
  await expireOverdue(deps.db);
  const filter: Record<string, unknown> = {
    status: "PUBLISHED",
    startsAt: { $lte: now() },
    endsAt: { $gte: now() },
  };
  if (query.category) {
    const category = await deps.db.promoCategories.findOne({ slug: query.category });
    if (!category) return [];
    const products = await deps.db.promoProducts
      .find({ categoryId: category.id })
      .project({ _id: 1 })
      .toArray();
    filter.productId = { $in: products.map((item) => item._id) };
  }
  if (query.q) {
    const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.title = { $regex: escaped, $options: "i" };
  }
  const rows = await deps.db.promotions
    .find(filter)
    .sort({ startsAt: -1 })
    .limit(query.limit)
    .toArray();
  const context = await loadPromotionContext(deps.db, rows);
  return joinPromotions(rows, context.products, context.categories, context.links);
}

function toLegacyOffer(
  promotion: Promotion,
  product: PromoProduct | null,
  category: PromoCategory | null,
  link: AffiliateLink | null,
) {
  return {
    id: promotion.id,
    slug: promotion.slug,
    title: promotion.title,
    description: promotion.description || null,
    imageUrl: product?.imageUrl ?? null,
    currentPrice: effectivePriceCents(promotion) / 100,
    originalPrice: promotion.originalPriceCents == null ? null : promotion.originalPriceCents / 100,
    discountPercent: promotion.discountPercent,
    couponCode: promotion.couponCode ?? null,
    affiliateUrl: link?.url ?? "",
    status: promotion.status,
    expiresAt: promotion.endsAt,
    publishedAt: promotion.startsAt,
    store: {
      id: link?.id ?? "parceiro",
      name: link?.label ?? "Loja parceira",
      slug: link ? slugify(link.label) : "parceiro",
      logoUrl: null,
    },
    category: category ? { name: category.name, slug: category.slug } : null,
  };
}

export function registerPromotionRoutes(app: Elysia, deps: PromotionDeps) {
  app.get("/v1/promotions", async ({ request }) => {
    const query = parseQuery(new URL(request.url), promotionQuery);
    const data = await publicPromotions(deps, query);
    return { data, total: data.length };
  });

  app.get("/v1/promotions/:slug", async ({ params }) => {
    await expireOverdue(deps.db);
    const promotion = await deps.db.promotions.findOne({
      slug: params.slug,
      status: "PUBLISHED",
      startsAt: { $lte: now() },
      endsAt: { $gte: now() },
    });
    if (!promotion) throw notFound("Promoção não encontrada ou fora do prazo.");
    const product = await deps.db.promoProducts.findOne({ _id: promotion.productId });
    const category = product
      ? await deps.db.promoCategories.findOne({ _id: product.categoryId })
      : null;
    const link = product
      ? await deps.db.affiliateLinks.findOne({ _id: product.affiliateLinkId })
      : null;
    return { data: toPublicPromotion(promotion, product, category, link) };
  });

  app.get("/v1/promotions/:slug/go", async ({ params, request }) => {
    const promotion = await deps.db.promotions.findOne({
      slug: params.slug,
      status: "PUBLISHED",
      startsAt: { $lte: now() },
      endsAt: { $gte: now() },
    });
    if (!promotion) throw notFound("Promoção não encontrada ou fora do prazo.");
    const product = await deps.db.promoProducts.findOne({ _id: promotion.productId });
    const link = product
      ? await deps.db.affiliateLinks.findOne({ _id: product.affiliateLinkId })
      : null;
    if (!link) throw notFound("Link de afiliado não configurado.");
    await deps.db.promotions.updateOne({ _id: promotion.id }, { $inc: { clicks: 1 } });
    return Response.redirect(promotionTargetUrl(promotion, link), 302);
  });

  app.get("/go/:slug", async ({ params }) => {
    const promotion = await deps.db.promotions.findOne({
      slug: params.slug,
      status: "PUBLISHED",
      startsAt: { $lte: now() },
      endsAt: { $gte: now() },
    });
    if (!promotion) throw notFound("Promoção não encontrada ou fora do prazo.");
    const product = await deps.db.promoProducts.findOne({ _id: promotion.productId });
    const link = product
      ? await deps.db.affiliateLinks.findOne({ _id: product.affiliateLinkId })
      : null;
    if (!link) throw notFound("Link de afiliado não configurado.");
    await deps.db.promotions.updateOne({ _id: promotion.id }, { $inc: { clicks: 1 } });
    return Response.redirect(promotionTargetUrl(promotion, link), 302);
  });

  // Compatibility layer for the storefront that still calls /offers.
  app.get("/v1/offers", async ({ request }) => {
    const data = await publicPromotions(deps, parseQuery(new URL(request.url), promotionQuery));
    return {
      data: data.map((item) => ({
        id: item.id,
        slug: item.slug,
        title: item.title,
        description: item.description || null,
        imageUrl: item.product.imageUrl ?? null,
        currentPrice: item.currentPriceCents / 100,
        originalPrice: item.originalPriceCents == null ? null : item.originalPriceCents / 100,
        discountPercent: item.discountPercent,
        couponCode: item.couponCode ?? null,
        affiliateUrl: "",
        status: item.status,
        expiresAt: item.endsAt,
        publishedAt: item.startsAt,
        store: { id: "parceiro", name: item.linkLabel, slug: slugify(item.linkLabel), logoUrl: null },
        category: item.category,
      })),
      total: data.length,
    };
  });

  app.get("/v1/offers/:slug", async ({ params }) => {
    const promotion = await deps.db.promotions.findOne({
      slug: params.slug,
      status: "PUBLISHED",
      startsAt: { $lte: now() },
      endsAt: { $gte: now() },
    });
    if (!promotion) throw notFound("Oferta não encontrada.");
    const product = await deps.db.promoProducts.findOne({ _id: promotion.productId });
    const category = product
      ? await deps.db.promoCategories.findOne({ _id: product.categoryId })
      : null;
    const link = product
      ? await deps.db.affiliateLinks.findOne({ _id: product.affiliateLinkId })
      : null;
    return toLegacyOffer(promotion, product, category, link);
  });

  app.get("/v1/offers/:slug/go", async ({ params }) => {
    const promotion = await deps.db.promotions.findOne({ slug: params.slug });
    if (!promotion) throw notFound("Oferta não encontrada.");
    const product = await deps.db.promoProducts.findOne({ _id: promotion.productId });
    const link = product
      ? await deps.db.affiliateLinks.findOne({ _id: product.affiliateLinkId })
      : null;
    if (!link) throw notFound("Link de afiliado não configurado.");
    await deps.db.promotions.updateOne({ _id: promotion.id }, { $inc: { clicks: 1 } });
    return Response.redirect(promotionTargetUrl(promotion, link), 302);
  });

  app.post("/v1/offers/:slug/click", async ({ params, request }) => {
    const promotion = await deps.db.promotions.findOne({ slug: params.slug });
    if (!promotion) throw notFound("Oferta não encontrada.");
    const product = await deps.db.promoProducts.findOne({ _id: promotion.productId });
    const link = product
      ? await deps.db.affiliateLinks.findOne({ _id: product.affiliateLinkId })
      : null;
    if (!link) throw notFound("Link de afiliado não configurado.");
    await deps.db.promotions.updateOne({ _id: promotion.id }, { $inc: { clicks: 1 } });
    return { url: promotionTargetUrl(promotion, link), source: new URL(request.url).searchParams.get("source") ?? "direct" };
  });

  // Admin authentication
  app.post("/v1/admin/login", async ({ request }) => {
    throttleLogin(request);
    const body = await readJson(request, z.object({ password: z.string().min(1).max(200) }));
    const { safeEqual, createSessionToken, sessionCookie } = await import("../auth");
    if (!safeEqual(body.password, deps.config.adminPassword)) {
      registerFailure(request);
      throw new ApiError(401, "Senha incorreta.", "UNAUTHORIZED");
    }
    loginAttempts.delete(clientKey(request));
    const token = createSessionToken(deps.config);
    return new Response(JSON.stringify({ authenticated: true }), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "set-cookie": sessionCookie(token, deps.config),
      },
    });
  });

  app.get("/v1/admin/session", async ({ request }) => {
    return { authenticated: isAdminRequest(request, deps.config) };
  });

  app.post("/v1/admin/logout", async () => {
    const { clearSessionCookie } = await import("../auth");
    return new Response(JSON.stringify({ authenticated: false }), {
      status: 200,
      headers: { "content-type": "application/json", "set-cookie": clearSessionCookie() },
    });
  });

  app.get("/v1/admin/overview", async ({ request }) => {
    requireAdmin(request, deps.config);
    const [promotions, published, products, categories, links, orders, pendingOrders, subscribers] =
      await Promise.all([
        deps.db.promotions.countDocuments(),
        deps.db.promotions.countDocuments({ status: "PUBLISHED" }),
        deps.db.promoProducts.countDocuments(),
        deps.db.promoCategories.countDocuments(),
        deps.db.affiliateLinks.countDocuments(),
        deps.db.orders.countDocuments(),
        deps.db.orders.countDocuments({ status: "PENDING_PAYMENT" }),
        deps.db.newsletter.countDocuments(),
      ]);
    return {
      data: { promotions, published, products, categories, links, orders, pendingOrders, subscribers },
    };
  });

  // Affiliate links
  app.get("/v1/admin/affiliate-links", async ({ request }) => {
    requireAdmin(request, deps.config);
    const data = await deps.db.affiliateLinks.find().sort({ label: 1 }).toArray();
    return { data: data.map(withoutMongoId) };
  });

  app.post("/v1/admin/affiliate-links", async ({ request }) => {
    requireAdmin(request, deps.config);
    const input = await readJson(request, affiliateLinkInputSchema);
    const timestamp = now();
    const link: AffiliateLink = { id: newId(), ...input, createdAt: timestamp, updatedAt: timestamp };
    await deps.db.affiliateLinks.insertOne({ _id: link.id, ...link });
    return { data: link };
  });

  app.patch("/v1/admin/affiliate-links/:id", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const input = await readJson(request, affiliateLinkInputSchema.partial());
    const updated = await deps.db.affiliateLinks.findOneAndUpdate(
      { _id: params.id },
      { $set: { ...input, updatedAt: now() } },
      { returnDocument: "after" },
    );
    if (!updated) throw notFound("Link não encontrado.");
    return { data: withoutMongoId(updated) };
  });

  app.delete("/v1/admin/affiliate-links/:id", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const product = await deps.db.promoProducts.findOne({ affiliateLinkId: params.id });
    if (product) throw conflict("Remova ou troque o link dos produtos antes de excluir.");
    const result = await deps.db.affiliateLinks.deleteOne({ _id: params.id });
    if (!result.deletedCount) throw notFound("Link não encontrado.");
    return { deleted: true };
  });

  // Promo categories
  app.get("/v1/admin/categories", async ({ request }) => {
    requireAdmin(request, deps.config);
    const data = await deps.db.promoCategories.find().sort({ name: 1 }).toArray();
    return { data: data.map(withoutMongoId) };
  });

  app.post("/v1/admin/categories", async ({ request }) => {
    requireAdmin(request, deps.config);
    const input = await readJson(request, promoCategoryInputSchema);
    const timestamp = now();
    const slug = await uniqueSlug(deps.db.promoCategories, slugBase(input.slug, input.name));
    const category: PromoCategory = {
      id: newId(),
      name: input.name,
      slug,
      description: input.description,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await deps.db.promoCategories.insertOne({ _id: category.id, ...category });
    return { data: category };
  });

  app.patch("/v1/admin/categories/:id", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const input = await readJson(request, promoCategoryInputSchema.partial());
    const patch: Record<string, unknown> = { ...input, updatedAt: now() };
    if (input.slug) patch.slug = await uniqueSlug(deps.db.promoCategories, input.slug, params.id);
    const updated = await deps.db.promoCategories.findOneAndUpdate(
      { _id: params.id },
      { $set: patch },
      { returnDocument: "after" },
    );
    if (!updated) throw notFound("Categoria não encontrada.");
    return { data: withoutMongoId(updated) };
  });

  app.delete("/v1/admin/categories/:id", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const product = await deps.db.promoProducts.findOne({ categoryId: params.id });
    if (product) throw conflict("Remova ou troque a categoria dos produtos antes de excluir.");
    const result = await deps.db.promoCategories.deleteOne({ _id: params.id });
    if (!result.deletedCount) throw notFound("Categoria não encontrada.");
    return { deleted: true };
  });

  // Promo products
  app.get("/v1/admin/products", async ({ request }) => {
    requireAdmin(request, deps.config);
    const data = await deps.db.promoProducts.find().sort({ name: 1 }).toArray();
    return { data: data.map(withoutMongoId) };
  });

  app.post("/v1/admin/products", async ({ request }) => {
    requireAdmin(request, deps.config);
    const input = await readJson(request, promoProductInputSchema);
    const [category, link] = await Promise.all([
      deps.db.promoCategories.findOne({ _id: input.categoryId }),
      deps.db.affiliateLinks.findOne({ _id: input.affiliateLinkId }),
    ]);
    if (!category) throw badRequest("Categoria não encontrada.");
    if (!link) throw badRequest("Link de afiliado não encontrado.");
    const timestamp = now();
    const slug = await uniqueSlug(deps.db.promoProducts, slugBase(input.slug, input.name));
    const product: PromoProduct = {
      id: newId(),
      name: input.name,
      slug,
      categoryId: input.categoryId,
      affiliateLinkId: input.affiliateLinkId,
      imageUrl: input.imageUrl,
      description: input.description,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await deps.db.promoProducts.insertOne({ _id: product.id, ...product });
    return { data: product };
  });

  app.patch("/v1/admin/products/:id", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const input = await readJson(request, promoProductInputSchema.partial());
    if (input.categoryId) {
      const category = await deps.db.promoCategories.findOne({ _id: input.categoryId });
      if (!category) throw badRequest("Categoria não encontrada.");
    }
    if (input.affiliateLinkId) {
      const link = await deps.db.affiliateLinks.findOne({ _id: input.affiliateLinkId });
      if (!link) throw badRequest("Link de afiliado não encontrado.");
    }
    const patch: Record<string, unknown> = { ...input, updatedAt: now() };
    if (input.slug) patch.slug = await uniqueSlug(deps.db.promoProducts, input.slug, params.id);
    const updated = await deps.db.promoProducts.findOneAndUpdate(
      { _id: params.id },
      { $set: patch },
      { returnDocument: "after" },
    );
    if (!updated) throw notFound("Produto não encontrado.");
    return { data: withoutMongoId(updated) };
  });

  app.delete("/v1/admin/products/:id", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const promotion = await deps.db.promotions.findOne({ productId: params.id });
    if (promotion) throw conflict("Remova as promoções deste produto antes de excluir.");
    const result = await deps.db.promoProducts.deleteOne({ _id: params.id });
    if (!result.deletedCount) throw notFound("Produto não encontrado.");
    return { deleted: true };
  });

  // Promotions
  app.get("/v1/admin/promotions", async ({ request }) => {
    requireAdmin(request, deps.config);
    await expireOverdue(deps.db);
    const rows = await deps.db.promotions.find().sort({ createdAt: -1 }).toArray();
    const context = await loadPromotionContext(deps.db, rows);
    return {
      data: rows.map((promotion) => {
        const product = context.products.get(promotion.productId) ?? null;
        const category = product ? context.categories.get(product.categoryId) ?? null : null;
        const link = product ? context.links.get(product.affiliateLinkId) ?? null : null;
        return {
          ...withoutMongoId(promotion),
          product: product ? { id: product.id, name: product.name } : null,
          category: category ? { id: category.id, name: category.name } : null,
          link: link ? { id: link.id, label: link.label, url: link.url } : null,
          publicUrl: `${deps.config.publicBaseUrl}/promocoes/${promotion.slug}`,
        };
      }),
    };
  });

  app.get("/v1/admin/promotions/:id", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const promotion = await deps.db.promotions.findOne({ _id: params.id });
    if (!promotion) throw notFound("Promoção não encontrada.");
    const product = await deps.db.promoProducts.findOne({ _id: promotion.productId });
    const category = product
      ? await deps.db.promoCategories.findOne({ _id: product.categoryId })
      : null;
    const link = product
      ? await deps.db.affiliateLinks.findOne({ _id: product.affiliateLinkId })
      : null;
    return {
      data: {
        ...withoutMongoId(promotion),
        product: product ? { id: product.id, name: product.name } : null,
        category: category ? { id: category.id, name: category.name } : null,
        link: link ? { id: link.id, label: link.label, url: link.url } : null,
      },
    };
  });

  app.post("/v1/admin/promotions", async ({ request }) => {
    requireAdmin(request, deps.config);
    const input = await readJson(request, promotionInputSchema);
    await assertPromotionRelations(deps.db, input);
    const timestamp = now();
    const slug = await uniqueSlug(deps.db.promotions, slugBase(input.slug, input.title));
    const promotion: Promotion = {
      id: newId(),
      title: input.title,
      slug,
      description: input.description,
      currentPriceCents: input.currentPriceCents,
      originalPriceCents: input.originalPriceCents,
      discountPercent:
        input.discountPercent ?? discountFromPrices(input.currentPriceCents, input.originalPriceCents),
      couponCode: input.couponCode,
      status: input.status,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      productId: input.productId,
      overridePriceCents: input.overridePriceCents,
      overrideUrl: input.overrideUrl,
      clicks: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await deps.db.promotions.insertOne({ _id: promotion.id, ...promotion });
    return { data: promotion };
  });

  app.patch("/v1/admin/promotions/:id", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const input = await readJson(request, promotionUpdateSchema);
    const current = await deps.db.promotions.findOne({ _id: params.id });
    if (!current) throw notFound("Promoção não encontrada.");
    if (input.productId) await assertPromotionRelations(deps.db, { ...input, productId: input.productId } as PromotionInput);
    const startsAt = input.startsAt ?? current.startsAt;
    const endsAt = input.endsAt ?? current.endsAt;
    if (endsAt <= startsAt) throw badRequest("O fim precisa ser depois do início.");
    const patch: Record<string, unknown> = { ...input, updatedAt: now() };
    if (input.slug) patch.slug = await uniqueSlug(deps.db.promotions, input.slug, params.id);
    if (input.discountPercent == null && (input.currentPriceCents != null || input.originalPriceCents != null)) {
      patch.discountPercent = discountFromPrices(
        input.currentPriceCents ?? current.currentPriceCents,
        input.originalPriceCents ?? current.originalPriceCents,
      );
    }
    const updated = await deps.db.promotions.findOneAndUpdate(
      { _id: params.id },
      { $set: patch },
      { returnDocument: "after" },
    );
    if (!updated) throw notFound("Promoção não encontrada.");
    return { data: withoutMongoId(updated) };
  });

  app.post("/v1/admin/promotions/:id/publish", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const promotion = await deps.db.promotions.findOne({ _id: params.id });
    if (!promotion) throw notFound("Promoção não encontrada.");
    if (promotion.endsAt <= now()) throw conflict("Atualize a data de fim antes de publicar.");
    const updated = await deps.db.promotions.findOneAndUpdate(
      { _id: params.id },
      { $set: { status: "PUBLISHED", updatedAt: now() } },
      { returnDocument: "after" },
    );
    return { data: updated ? withoutMongoId(updated) : null };
  });

  app.post("/v1/admin/promotions/:id/unpublish", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const updated = await deps.db.promotions.findOneAndUpdate(
      { _id: params.id },
      { $set: { status: "DRAFT", updatedAt: now() } },
      { returnDocument: "after" },
    );
    if (!updated) throw notFound("Promoção não encontrada.");
    return { data: withoutMongoId(updated) };
  });

  app.delete("/v1/admin/promotions/:id", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const result = await deps.db.promotions.deleteOne({ _id: params.id });
    if (!result.deletedCount) throw notFound("Promoção não encontrada.");
    return { deleted: true };
  });
}

async function assertPromotionRelations(db: Database, input: PromotionInput): Promise<void> {
  const product = await db.promoProducts.findOne({ _id: input.productId });
  if (!product) throw badRequest("Produto da promoção não encontrado.");
  const category = await db.promoCategories.findOne({ _id: product.categoryId });
  const link = await db.affiliateLinks.findOne({ _id: product.affiliateLinkId });
  if (!category) throw badRequest("Categoria do produto não encontrada.");
  if (!link) throw badRequest("Link de afiliado do produto não encontrado.");
}

