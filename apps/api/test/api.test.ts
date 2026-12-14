import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../src/app";
import { connectMongo, type MongoConnection } from "../src/db";
import type { AppConfig } from "../src/config";

let mongo: MongoMemoryServer;
let connection: MongoConnection;
let app: ReturnType<typeof createApp>;
let cookie = "";

const config: AppConfig = {
  port: 0,
  host: "127.0.0.1",
  mongodbUri: "",
  mongodbDb: "mimelie_test",
  apiToken: "test-api-token",
  adminPassword: "test-panel-password",
  sessionSecret: "test-session-secret-with-at-least-32-characters",
  publicBaseUrl: "http://localhost:8788",
  storeOrigin: "http://localhost:3000",
  panelOrigin: "http://localhost:5174",
  pixKey: "test@mimelie.local",
  pixMerchantName: "MIMELIE",
  pixMerchantCity: "SAO PAULO",
  freeShippingAboveCents: 19900,
  standardShippingCents: 1990,
  panelDist: "/tmp/mimelie-panel-missing",
  environment: "test",
};

const api = (path: string, init: RequestInit = {}) =>
  app.handle(new Request(`http://localhost${path}`, init));

const json = async (path: string, init: RequestInit = {}) => {
  const response = await api(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
    body: init.body == null ? undefined : typeof init.body === "string" ? init.body : JSON.stringify(init.body),
  });
  return { response, body: await response.json().catch(() => null) };
};

const admin = (path: string, init: RequestInit = {}) =>
  json(path, {
    ...init,
    headers: { cookie, ...(init.headers ?? {}) },
  });

beforeAll(async () => {
  const external = process.env.MONGODB_TEST_URI;
  const dbName = `mimelie_test_${process.pid}`;
  if (external) {
    connection = await connectMongo(external, dbName);
  } else {
    mongo = await MongoMemoryServer.create();
    connection = await connectMongo(mongo.getUri(), dbName);
  }
  config.mongodbUri = mongo.getUri();
  app = createApp({ db: connection.db, config });
  const login = await json("/v1/admin/login", {
    method: "POST",
    body: JSON.stringify({ password: config.adminPassword }),
  });
  cookie = (login.response.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}, 180_000);

afterAll(async () => {
  await connection?.dropDatabase();
  await connection?.close();
  await mongo?.stop();
});

describe("health and auth", () => {
  it("reports a healthy database", async () => {
    const { response, body } = await json("/v1/health");
    expect(response.status).toBe(200);
    expect(body.status).toBe("ok");
  });

  it("rejects the admin area without a session", async () => {
    const { response } = await json("/v1/admin/affiliate-links");
    expect(response.status).toBe(401);
  });

  it("accepts the configured bearer token", async () => {
    const { response } = await json("/v1/admin/affiliate-links", {
      headers: { authorization: `Bearer ${config.apiToken}` },
    });
    expect(response.status).toBe(200);
  });

  it("rejects a wrong panel password", async () => {
    const { response } = await json("/v1/admin/login", {
      method: "POST",
      body: JSON.stringify({ password: "wrong" }),
    });
    expect(response.status).toBe(401);
  });
});

describe("promotions", () => {
  let linkId = "";
  let categoryId = "";
  let productId = "";
  let promotionId = "";
  let slug = "";

  it("creates an affiliate link", async () => {
    const { response, body } = await admin("/v1/admin/affiliate-links", {
      method: "POST",
      body: JSON.stringify({ label: "Loja da Beleza", url: "https://example.com/produto" }),
    });
    expect(response.status).toBe(200);
    linkId = body.data.id;
    expect(linkId).toBeTruthy();
  });

  it("creates a category and a product", async () => {
    const category = await admin("/v1/admin/categories", {
      method: "POST",
      body: JSON.stringify({ name: "Cílios", description: "Achados de cílios" }),
    });
    expect(category.response.status).toBe(200);
    categoryId = category.body.data.id;

    const product = await admin("/v1/admin/products", {
      method: "POST",
      body: JSON.stringify({
        name: "Curva de Caramelo",
        categoryId,
        affiliateLinkId: linkId,
        imageUrl: "https://example.com/curva.jpg",
      }),
    });
    expect(product.response.status).toBe(200);
    productId = product.body.data.id;
  });

  it("creates a draft promotion that stays hidden", async () => {
    const created = await admin("/v1/admin/promotions", {
      method: "POST",
      body: JSON.stringify({
        title: "Curva de Caramelo com 30%",
        description: "Achado da semana",
        currentPriceCents: 3490,
        originalPriceCents: 4990,
        couponCode: "MIMELIE30",
        startsAt: new Date(Date.now() - 60_000).toISOString(),
        endsAt: new Date(Date.now() + 86_400_000).toISOString(),
        productId,
      }),
    });
    expect(created.response.status).toBe(200);
    promotionId = created.body.data.id;
    slug = created.body.data.slug;
    expect(created.body.data.status).toBe("DRAFT");
    expect(created.body.data.discountPercent).toBe(30);

    const listed = await json("/v1/promotions");
    expect(listed.body.data).toHaveLength(0);
  });

  it("publishes the promotion and shows it publicly", async () => {
    const published = await admin(`/v1/admin/promotions/${promotionId}/publish`, { method: "POST" });
    expect(published.response.status).toBe(200);

    const listed = await json("/v1/promotions");
    expect(listed.body.data).toHaveLength(1);
    expect(listed.body.data[0].slug).toBe(slug);
    expect(listed.body.data[0].category.name).toBe("Cílios");

    const detail = await json(`/v1/promotions/${slug}`);
    expect(detail.response.status).toBe(200);
    expect(detail.body.data.title).toContain("Curva de Caramelo");
  });

  it("renders the public promotion page", async () => {
    const page = await api(`/promocoes/${slug}`);
    const html = await page.text();
    expect(page.status).toBe(200);
    expect(html).toContain("Curva de Caramelo");
    expect(html).toContain("/go/");
  });

  it("counts the click and redirects to the affiliate link", async () => {
    const response = await api(`/go/${slug}`);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://example.com/produto");

    const list = await admin("/v1/admin/promotions");
    const item = list.body.data.find((entry: { id: string }) => entry.id === promotionId);
    expect(item.clicks).toBe(1);
  });

  it("filters by category", async () => {
    const filtered = await json("/v1/promotions?category=cilios");
    expect(filtered.body.data).toHaveLength(1);
    const empty = await json("/v1/promotions?category=nao-existe");
    expect(empty.body.data).toHaveLength(0);
  });

  it("hides an expired promotion", async () => {
    await admin(`/v1/admin/promotions/${promotionId}`, {
      method: "PATCH",
      body: JSON.stringify({
        endsAt: new Date(Date.now() - 1000).toISOString(),
      }),
    });
    const listed = await json("/v1/promotions");
    expect(listed.body.data).toHaveLength(0);
  });

  it("blocks deleting a product used by a promotion", async () => {
    const { response } = await admin(`/v1/admin/products/${productId}`, { method: "DELETE" });
    expect(response.status).toBe(409);
  });
});

describe("storefront and orders", () => {
  let categoryId = "";
  let productId = "";
  let variantId = "";

  it("creates store catalog data", async () => {
    const category = await admin("/v1/admin/store/categories", {
      method: "POST",
      body: JSON.stringify({ name: "Cílios da loja" }),
    });
    expect(category.response.status).toBe(200);
    categoryId = category.body.data.id;

    const product = await admin("/v1/admin/store/products", {
      method: "POST",
      body: JSON.stringify({
        name: "Nuvem de Cacau",
        shortDescription: "Volume delicado",
        categoryId,
        status: "ACTIVE",
        variants: [
          { name: "Volume leve", sku: "CIL-NUVEM-01", priceCents: 5590, stock: 10, active: true },
        ],
      }),
    });
    expect(product.response.status).toBe(200);
    productId = product.body.data.id;
    variantId = product.body.data.variants[0].id;
  });

  it("serves the catalog", async () => {
    const { body } = await json("/v1/catalog/products");
    expect(body.some((item: { slug: string }) => item.slug === "nuvem-de-cacau")).toBe(true);
    const product = await json("/v1/catalog/products/nuvem-de-cacau");
    expect(product.response.status).toBe(200);
    expect(product.body.variants[0].price).toBe(5590);
  });

  it("creates an order with PIX and tracks it by token", async () => {
    const checkout = await json("/v1/orders/checkout", {
      method: "POST",
      headers: { "idempotency-key": "test-idempotency-key-001" },
      body: JSON.stringify({
        email: "cliente@example.com",
        name: "Cliente Teste",
        phone: "11999999999",
        items: [{ variantId, quantity: 2 }],
        shippingAddress: {
          recipient: "Cliente Teste",
          postalCode: "01001000",
          street: "Rua Teste",
          number: "10",
          district: "Centro",
          city: "São Paulo",
          state: "SP",
          country: "BR",
        },
        shippingQuoteId: "site-standard",
        consentVersion: "2026-01",
      }),
    });
    expect(checkout.response.status).toBe(201);
    expect(checkout.body.pix.copyPaste).toContain("BR.GOV.BCB.PIX");
    expect(checkout.body.order.total).toBe(13170);

    const order = await json(`/v1/orders/${checkout.body.order.id}`, {
      headers: { "x-order-access-token": checkout.body.accessToken },
    });
    expect(order.response.status).toBe(200);
    expect(order.body.number).toBe(checkout.body.order.number);

    const denied = await json(`/v1/orders/${checkout.body.order.id}`, {
      headers: { "x-order-access-token": "wrong-token" },
    });
    expect(denied.response.status).toBe(404);

    const paid = await admin(`/v1/admin/orders/${checkout.body.order.id}/paid`, { method: "POST" });
    expect(paid.response.status).toBe(200);
    expect(paid.body.data.status).toBe("PAID");

    const catalog = await json("/v1/catalog/products/nuvem-de-cacau");
    expect(catalog.body.variants[0].stock).toBe(8);
  });

  it("registers newsletter subscribers once", async () => {
    const first = await json("/v1/newsletter", {
      method: "POST",
      body: JSON.stringify({ email: "News@Example.com" }),
    });
    const second = await json("/v1/newsletter", {
      method: "POST",
      body: JSON.stringify({ email: "news@example.com" }),
    });
    expect(first.body.subscribed).toBe(true);
    expect(second.body.subscribed).toBe(true);
    const list = await admin("/v1/admin/newsletter");
    expect(list.body.data.filter((item: { email: string }) => item.email === "news@example.com")).toHaveLength(1);
  });
});
