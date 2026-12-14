import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { MongoMemoryServer } from "mongodb-memory-server";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createApp } from "../../api/src/app";
import { connectMongo, type MongoConnection } from "../../api/src/db";
import type { AppConfig } from "../../api/src/config";
import { createMcpServer } from "../src/server";

let mongo: MongoMemoryServer;
let connection: MongoConnection;
let http: ReturnType<typeof Bun.serve>;
let client: Client;
let apiUrl = "";

const config: AppConfig = {
  port: 0,
  host: "127.0.0.1",
  mongodbUri: "",
  mongodbDb: "mimelie_mcp_test",
  apiToken: "mcp-test-token",
  adminPassword: "mcp-test-password",
  sessionSecret: "mcp-test-session-secret-with-at-least-32-characters",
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

type ToolPayload = { data: unknown };

async function callTool(name: string, args: Record<string, unknown> = {}) {
  const result = (await client.callTool({ name, arguments: args })) as {
    content: Array<{ type: string; text: string }>;
    isError?: boolean;
  };
  const text = result.content[0]?.text ?? "";
  const parsed = JSON.parse(text) as ToolPayload;
  if (result.isError) throw new Error(text);
  return parsed;
}

beforeAll(async () => {
  const external = process.env.MONGODB_TEST_URI;
  const dbName = `mimelie_mcp_test_${process.pid}`;
  if (external) {
    connection = await connectMongo(external, dbName);
  } else {
    mongo = await MongoMemoryServer.create();
    connection = await connectMongo(mongo.getUri(), dbName);
  }
  const app = createApp({ db: connection.db, config });
  http = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: app.fetch });
  apiUrl = `http://127.0.0.1:${http.port}`;

  const server = createMcpServer({ apiUrl, apiToken: config.apiToken });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  client = new Client({ name: "mimelie-mcp-test", version: "1.0.0" });
  await client.connect(clientTransport);
}, 180_000);

afterAll(async () => {
  await client?.close();
  http?.stop(true);
  await connection?.dropDatabase();
  await connection?.close();
  await mongo?.stop();
});

describe("MCP promotions server", () => {
  it("lists the promotion tools", async () => {
    const tools = await client.listTools();
    const names = tools.tools.map((tool) => tool.name).sort();
    expect(names).toContain("create_promotion");
    expect(names).toContain("publish_promotion");
    expect(names).toContain("delete_affiliate_link");
    expect(names.length).toBeGreaterThanOrEqual(18);
  });

  it("creates and lists the four entities through tools", async () => {
    const link = await callTool("create_affiliate_link", {
      label: "Loja parceira MCP",
      url: "https://example.com/mcp-product",
    });
    const linkId = (link.data as { id: string }).id;

    const category = await callTool("create_category", { name: "MCP Categoria" });
    const categoryId = (category.data as { id: string }).id;

    const product = await callTool("create_product", {
      name: "Produto MCP",
      categoryId,
      affiliateLinkId: linkId,
    });
    const productId = (product.data as { id: string }).id;

    const promotion = await callTool("create_promotion", {
      title: "Promoção via MCP",
      description: "Criada por teste automatizado",
      currentPriceCents: 1990,
      originalPriceCents: 2990,
      startsAt: new Date(Date.now() - 60_000).toISOString(),
      endsAt: new Date(Date.now() + 86_400_000).toISOString(),
      productId,
    });
    const promotionId = (promotion.data as { id: string }).id;
    expect((promotion.data as { status: string }).status).toBe("DRAFT");

    const links = await callTool("list_affiliate_links");
    expect((links.data as Array<{ id: string }>).some((item) => item.id === linkId)).toBe(true);

    const categories = await callTool("list_categories");
    expect((categories.data as Array<{ id: string }>).some((item) => item.id === categoryId)).toBe(true);

    const products = await callTool("list_products");
    expect((products.data as Array<{ id: string }>).some((item) => item.id === productId)).toBe(true);

    const published = await callTool("publish_promotion", { id: promotionId });
    expect((published.data as { status: string }).status).toBe("PUBLISHED");

    const publicList = await fetch(`${apiUrl}/v1/promotions`).then((response) => response.json()) as {
      data: Array<{ slug: string }>;
    };
    expect(publicList.data.some((item) => item.slug === "promocao-via-mcp")).toBe(true);

    const unpublished = await callTool("unpublish_promotion", { id: promotionId });
    expect((unpublished.data as { status: string }).status).toBe("DRAFT");

    const updated = await callTool("update_promotion", { id: promotionId, title: "Promoção via MCP editada" });
    expect((updated.data as { title: string }).title).toBe("Promoção via MCP editada");

    const renamedLink = await callTool("update_affiliate_link", { id: linkId, label: "Loja parceira MCP editada" });
    expect((renamedLink.data as { label: string }).label).toBe("Loja parceira MCP editada");

    await callTool("delete_promotion", { id: promotionId });
    const remaining = await callTool("list_promotions");
    expect((remaining.data as Array<{ id: string }>).some((item) => item.id === promotionId)).toBe(false);
  });

  it("requires the API token", async () => {
    const unauthorized = await fetch(`${apiUrl}/v1/admin/affiliate-links`);
    expect(unauthorized.status).toBe(401);
  });
});
