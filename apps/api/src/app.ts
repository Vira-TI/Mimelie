import { Elysia } from "elysia";
import { extname, join, normalize, sep } from "node:path";
import type { AppConfig } from "./config";
import type { Database } from "./types";
import { errorResponse } from "./http";
import { registerPromotionRoutes, expireOverdue } from "./routes/promotions";
import { registerStoreRoutes } from "./routes/store";
import { registerOrderRoutes } from "./routes/orders";
import {
  renderNotFound,
  renderPromotionDetail,
  renderPromotionList,
} from "./site/promotions";
import { toPublicPromotion } from "./helpers";

export type AppDeps = { db: Database; config: AppConfig };

const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};

export function createApp(deps: AppDeps) {
  const app = new Elysia();

  app.onRequest(({ request, set }) => {
    const origin = request.headers.get("origin");
    const allowed = [deps.config.storeOrigin, deps.config.panelOrigin, deps.config.publicBaseUrl];
    if (origin && allowed.includes(origin)) {
      set.headers["access-control-allow-origin"] = origin;
      set.headers["access-control-allow-credentials"] = "true";
      set.headers["vary"] = "Origin";
    }
  });

  app.options("*", ({ request }) => {
    const origin = request.headers.get("origin");
    const allowed = [deps.config.storeOrigin, deps.config.panelOrigin, deps.config.publicBaseUrl];
    return new Response(null, {
      status: 204,
      headers: {
        ...(origin && allowed.includes(origin)
          ? { "access-control-allow-origin": origin, "access-control-allow-credentials": "true", vary: "Origin" }
          : {}),
        "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
        "access-control-allow-headers":
          "content-type,authorization,x-admin-token,idempotency-key,x-order-access-token",
        "access-control-max-age": "86400",
      },
    });
  });

  app.get("/v1/health", async () => {
    const started = Date.now();
    try {
      await deps.db.affiliateLinks.findOne({}, { projection: { _id: 1 } });
      return { status: "ok", database: "up", latencyMs: Date.now() - started };
    } catch {
      return new Response(JSON.stringify({ status: "degraded", database: "down" }), {
        status: 503,
        headers: { "content-type": "application/json" },
      });
    }
  });

  registerPromotionRoutes(app, deps);
  registerStoreRoutes(app, deps);
  registerOrderRoutes(app, deps);

  app.get("/promocoes", async ({ request }) => {
    const url = new URL(request.url);
    const category = url.searchParams.get("categoria") ?? undefined;
    const [promotions, categories] = await Promise.all([
      listPublic(deps, { category }),
      deps.db.promoCategories.find().sort({ name: 1 }).toArray(),
    ]);
    return html(
      renderPromotionList(
        promotions,
        categories.map((item) => ({ name: item.name, slug: item.slug })),
        category,
        deps.config,
      ),
    );
  });

  app.get("/promocoes/categoria/:slug", async ({ params }) => {
    const [promotions, categories] = await Promise.all([
      listPublic(deps, { category: params.slug }),
      deps.db.promoCategories.find().sort({ name: 1 }).toArray(),
    ]);
    if (!categories.some((item) => item.slug === params.slug)) {
      return new Response(renderNotFound(deps.config), {
        status: 404,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
    return html(
      renderPromotionList(
        promotions,
        categories.map((item) => ({ name: item.name, slug: item.slug })),
        params.slug,
        deps.config,
      ),
    );
  });

  app.get("/promocoes/:slug", async ({ params }) => {
    await expireOverdue(deps.db);
    const promotion = await deps.db.promotions.findOne({
      slug: params.slug,
      status: "PUBLISHED",
      startsAt: { $lte: new Date() },
      endsAt: { $gte: new Date() },
    });
    if (!promotion) {
      return new Response(renderNotFound(deps.config), {
        status: 404,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
    const product = await deps.db.promoProducts.findOne({ _id: promotion.productId });
    const category = product
      ? await deps.db.promoCategories.findOne({ _id: product.categoryId })
      : null;
    const link = product
      ? await deps.db.affiliateLinks.findOne({ _id: product.affiliateLinkId })
      : null;
    return html(renderPromotionDetail(toPublicPromotion(promotion, product, category, link), deps.config));
  });

  // Panel static assets, served by the same process in production.
  app.get("/admin", async () => {
    const index = Bun.file(join(deps.config.panelDist, "index.html"));
    if (!(await index.exists())) {
      return new Response("Painel não compilado. Rode o build do painel.", { status: 404 });
    }
    return new Response(index, { headers: { "content-type": "text/html; charset=utf-8" } });
  });
  app.get("/admin/*", async ({ request }) => {
    const url = new URL(request.url);
    const relative = decodeURIComponent(url.pathname.slice("/admin/".length));
    const safe = normalize(relative).replace(/^(\.\.[/\\])+/, "");
    const root = normalize(deps.config.panelDist);
    const candidate = join(root, safe);
    if (candidate !== root && !candidate.startsWith(`${root}${sep}`)) {
      return new Response("Not found", { status: 404 });
    }
    const file = Bun.file(candidate);
    if (await file.exists()) {
      return new Response(file, {
        headers: { "content-type": mime[extname(candidate)] ?? file.type ?? "application/octet-stream" },
      });
    }
    if (extname(candidate)) return new Response("Not found", { status: 404 });
    const index = Bun.file(join(deps.config.panelDist, "index.html"));
    if (await index.exists()) {
      return new Response(index, { headers: { "content-type": "text/html; charset=utf-8" } });
    }
    return new Response("Painel não compilado. Rode o build do painel.", { status: 404 });
  });

  app.get("/", () => ({
    service: "mimelie",
    version: "2.0.0",
    health: "/v1/health",
    promotions: "/promocoes",
    panel: "/admin/",
  }));

  app.onError(({ error }) => errorResponse(error));

  return app;
}

function html(value: string): Response {
  return new Response(value, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=30, stale-while-revalidate=120",
    },
  });
}

async function listPublic(deps: AppDeps, query: { category?: string }) {
  await expireOverdue(deps.db);
  const filter: Record<string, unknown> = {
    status: "PUBLISHED",
    startsAt: { $lte: new Date() },
    endsAt: { $gte: new Date() },
  };
  if (query.category) {
    const category = await deps.db.promoCategories.findOne({ slug: query.category });
    if (!category) return [];
    const products = await deps.db.promoProducts.find({ categoryId: category.id }).toArray();
    filter.productId = { $in: products.map((item) => item.id) };
  }
  const rows = await deps.db.promotions.find(filter).sort({ startsAt: -1 }).limit(200).toArray();
  const products = await deps.db.promoProducts
    .find({ _id: { $in: rows.map((item) => item.productId) } })
    .toArray();
  const productMap = new Map(products.map((item) => [item.id, item]));
  const categories = await deps.db.promoCategories
    .find({ _id: { $in: products.map((item) => item.categoryId) } })
    .toArray();
  const links = await deps.db.affiliateLinks
    .find({ _id: { $in: products.map((item) => item.affiliateLinkId) } })
    .toArray();
  const categoryMap = new Map(categories.map((item) => [item.id, item]));
  const linkMap = new Map(links.map((item) => [item.id, item]));
  return rows.map((promotion) => {
    const product = productMap.get(promotion.productId) ?? null;
    return toPublicPromotion(
      promotion,
      product,
      product ? categoryMap.get(product.categoryId) ?? null : null,
      product ? linkMap.get(product.affiliateLinkId) ?? null : null,
    );
  });
}
