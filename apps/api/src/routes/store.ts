import { Elysia } from "elysia";
import { z } from "zod";
import { slugSchema } from "@mimelie/contracts";
import type { Database, StoreCategory, StoreProduct, StoreVariant } from "../types";
import type { AppConfig } from "../config";
import { isAdminRequest } from "../auth";
import { badRequest, conflict, notFound, parseQuery, readJson, unauthorized } from "../http";
import { newId, now, slugBase, uniqueSlug, withoutMongoId } from "../helpers";

type StoreDeps = { db: Database; config: AppConfig };

const categoryInput = z.object({
  name: z.string().trim().min(2).max(120),
  slug: slugSchema.optional(),
  position: z.coerce.number().int().min(0).max(999).default(0),
});

const variantInput = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(80),
  sku: z.string().trim().min(1).max(80),
  priceCents: z.number().int().nonnegative(),
  compareAtCents: z.number().int().nonnegative().optional(),
  stock: z.number().int().min(0),
  active: z.boolean().default(true),
});

const productInput = z.object({
  name: z.string().trim().min(2).max(160),
  slug: slugSchema.optional(),
  shortDescription: z.string().trim().min(2).max(300),
  description: z.string().trim().max(4000).optional(),
  categoryId: z.string().min(1),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).default("DRAFT"),
  images: z.array(z.object({ key: z.string().trim().min(1), alt: z.string().trim().max(300) })).max(12).default([]),
  variants: z.array(variantInput).min(1).max(50),
});

const productQuery = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
});

function requireAdmin(request: Request, config: AppConfig): void {
  if (!isAdminRequest(request, config)) throw unauthorized();
}

function normalizeVariants(variants: z.infer<typeof variantInput>[]): StoreVariant[] {
  const seen = new Set<string>();
  return variants.map((variant) => {
    const sku = variant.sku.toUpperCase();
    if (seen.has(sku)) throw badRequest(`SKU repetido: ${sku}.`);
    seen.add(sku);
    return {
      id: variant.id ?? newId(),
      name: variant.name,
      sku,
      priceCents: variant.priceCents,
      compareAtCents: variant.compareAtCents,
      stock: variant.stock,
      active: variant.active,
    };
  });
}

function serializeProduct(product: StoreProduct, categoryName: string) {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    shortDescription: product.shortDescription,
    description: product.description ?? null,
    category: categoryName,
    categoryId: product.categoryId,
    status: product.status,
    publishedAt: product.publishedAt ?? null,
    variants: product.variants
      .filter((variant) => variant.active)
      .map((variant) => ({
        id: variant.id,
        name: variant.name,
        price: variant.priceCents,
        compareAt: variant.compareAtCents ?? null,
        sku: variant.sku,
        stock: variant.stock,
      })),
    images: product.images,
  };
}

export function registerStoreRoutes(app: Elysia, deps: StoreDeps) {
  app.get("/v1/catalog/products", async ({ request }) => {
    const query = parseQuery(new URL(request.url), productQuery);
    const filter: Record<string, unknown> = { status: "ACTIVE" };
    if (query.q) {
      const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [{ name: { $regex: escaped, $options: "i" } }, { shortDescription: { $regex: escaped, $options: "i" } }];
    }
    if (query.category) {
      const category = await deps.db.storeCategories.findOne({ slug: query.category });
      if (!category) return [];
      filter.categoryId = category.id;
    }
    const [products, categories] = await Promise.all([
      deps.db.storeProducts.find(filter).sort({ publishedAt: -1, createdAt: -1 }).toArray(),
      deps.db.storeCategories.find().toArray(),
    ]);
    const names = new Map(categories.map((category) => [category.id, category.name]));
    return products.map((product) => serializeProduct(product, names.get(product.categoryId) ?? "Coleção"));
  });

  app.get("/v1/catalog/products/:slug", async ({ params }) => {
    const product = await deps.db.storeProducts.findOne({ slug: params.slug, status: "ACTIVE" });
    if (!product) throw notFound("Produto não encontrado.");
    const category = await deps.db.storeCategories.findOne({ _id: product.categoryId });
    return serializeProduct(product, category?.name ?? "Coleção");
  });

  app.get("/v1/categories", async () => {
    const data = await deps.db.storeCategories.find().sort({ position: 1, name: 1 }).toArray();
    return { data: data.map(withoutMongoId) };
  });

  app.get("/v1/content/posts", async () => {
    return deps.db.contentPosts
      .find({ status: "PUBLISHED", publishedAt: { $lte: now() } })
      .sort({ publishedAt: -1 })
      .toArray();
  });

  app.get("/v1/content/posts/:slug", async ({ params }) => {
    const post = await deps.db.contentPosts.findOne({
      slug: params.slug,
      status: "PUBLISHED",
      publishedAt: { $lte: now() },
    });
    if (!post) throw notFound("Conteúdo não encontrado.");
    return post;
  });

  app.post("/v1/newsletter", async ({ request }) => {
    const input = await readJson(
      request,
      z.object({
        email: z.string().email().transform((value) => value.trim().toLowerCase()),
        name: z.string().trim().max(120).optional(),
      }),
    );
    const existing = await deps.db.newsletter.findOne({ email: input.email });
    if (!existing) {
      const id = newId();
      try {
        await deps.db.newsletter.insertOne({
          _id: id,
          id,
          email: input.email,
          status: "PENDING",
          createdAt: now(),
        });
      } catch (error) {
        if (!(error instanceof Error && error.message.includes("E11000"))) throw error;
      }
    }
    return { subscribed: true };
  });

  // Admin store categories
  app.get("/v1/admin/store/categories", async ({ request }) => {
    requireAdmin(request, deps.config);
    const data = await deps.db.storeCategories.find().sort({ position: 1, name: 1 }).toArray();
    return { data: data.map(withoutMongoId) };
  });

  app.post("/v1/admin/store/categories", async ({ request }) => {
    requireAdmin(request, deps.config);
    const input = await readJson(request, categoryInput);
    const slug = await uniqueSlug(deps.db.storeCategories, slugBase(input.slug, input.name));
    const timestamp = now();
    const category: StoreCategory = {
      id: newId(),
      name: input.name,
      slug,
      position: input.position,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await deps.db.storeCategories.insertOne({ _id: category.id, ...category });
    return { data: category };
  });

  app.patch("/v1/admin/store/categories/:id", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const input = await readJson(request, categoryInput.partial());
    const patch: Record<string, unknown> = { ...input, updatedAt: now() };
    if (input.slug) patch.slug = await uniqueSlug(deps.db.storeCategories, input.slug, params.id);
    const updated = await deps.db.storeCategories.findOneAndUpdate(
      { _id: params.id },
      { $set: patch },
      { returnDocument: "after" },
    );
    if (!updated) throw notFound("Categoria não encontrada.");
    return { data: withoutMongoId(updated) };
  });

  app.delete("/v1/admin/store/categories/:id", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const product = await deps.db.storeProducts.findOne({ categoryId: params.id });
    if (product) throw conflict("Mova os produtos para outra categoria antes de excluir.");
    const result = await deps.db.storeCategories.deleteOne({ _id: params.id });
    if (!result.deletedCount) throw notFound("Categoria não encontrada.");
    return { deleted: true };
  });

  // Admin store products
  app.get("/v1/admin/store/products", async ({ request }) => {
    requireAdmin(request, deps.config);
    const [products, categories] = await Promise.all([
      deps.db.storeProducts.find().sort({ createdAt: -1 }).toArray(),
      deps.db.storeCategories.find().toArray(),
    ]);
    const names = new Map(categories.map((category) => [category.id, category.name]));
    return {
      data: products.map((product) => ({
        ...withoutMongoId(product),
        category: names.get(product.categoryId) ?? "Sem categoria",
      })),
    };
  });

  app.post("/v1/admin/store/products", async ({ request }) => {
    requireAdmin(request, deps.config);
    const input = await readJson(request, productInput);
    const category = await deps.db.storeCategories.findOne({ _id: input.categoryId });
    if (!category) throw badRequest("Categoria da loja não encontrada.");
    const slug = await uniqueSlug(deps.db.storeProducts, slugBase(input.slug, input.name));
    const timestamp = now();
    const product: StoreProduct = {
      id: newId(),
      slug,
      name: input.name,
      shortDescription: input.shortDescription,
      description: input.description,
      categoryId: input.categoryId,
      status: input.status,
      images: input.images,
      variants: normalizeVariants(input.variants),
      publishedAt: input.status === "ACTIVE" ? timestamp : undefined,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await deps.db.storeProducts.insertOne({ _id: product.id, ...product });
    return { data: product };
  });

  app.patch("/v1/admin/store/products/:id", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const input = await readJson(request, productInput.partial());
    const current = await deps.db.storeProducts.findOne({ _id: params.id });
    if (!current) throw notFound("Produto não encontrado.");
    if (input.categoryId) {
      const category = await deps.db.storeCategories.findOne({ _id: input.categoryId });
      if (!category) throw badRequest("Categoria da loja não encontrada.");
    }
    const patch: Record<string, unknown> = { ...input, updatedAt: now() };
    if (input.variants) patch.variants = normalizeVariants(input.variants);
    if (input.slug) patch.slug = await uniqueSlug(deps.db.storeProducts, input.slug, params.id);
    if (input.status === "ACTIVE" && current.status !== "ACTIVE") patch.publishedAt = now();
    const updated = await deps.db.storeProducts.findOneAndUpdate(
      { _id: params.id },
      { $set: patch },
      { returnDocument: "after" },
    );
    return { data: updated ? withoutMongoId(updated) : null };
  });

  app.delete("/v1/admin/store/products/:id", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const product = await deps.db.storeProducts.findOne({ _id: params.id });
    if (!product) throw notFound("Produto não encontrado.");
    const variantIds = product.variants.map((variant) => variant.id);
    const used = await deps.db.orders.findOne({ "items.variantId": { $in: variantIds } });
    if (used) throw conflict("Este produto tem pedidos e não pode ser excluído.");
    const result = await deps.db.storeProducts.deleteOne({ _id: params.id });
    if (!result.deletedCount) throw notFound("Produto não encontrado.");
    return { deleted: true };
  });

  // Admin newsletter
  app.get("/v1/admin/newsletter", async ({ request }) => {
    requireAdmin(request, deps.config);
    const data = await deps.db.newsletter.find().sort({ createdAt: -1 }).limit(500).toArray();
    return { data: data.map(withoutMongoId) };
  });
}
