import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

export type McpOptions = {
  apiUrl: string;
  apiToken: string;
};

type ToolResult = {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
};

const errorResult = (error: unknown): ToolResult => ({
  isError: true,
  content: [{ type: "text", text: error instanceof Error ? error.message : String(error) }],
});

const jsonResult = (value: unknown): ToolResult => ({
  content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
});

async function callApi<T>(
  options: McpOptions,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${options.apiUrl.replace(/\/+$/, "")}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${options.apiToken}`,
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      body && typeof body === "object" && "message" in body
        ? String((body as { message: unknown }).message)
        : `API respondeu ${response.status}.`;
    throw new Error(message);
  }
  return body as T;
}

const idShape = { id: z.string().min(1).describe("ID do registro") };

function optionalShape(shape: Record<string, z.ZodTypeAny>): Record<string, z.ZodTypeAny> {
  return Object.fromEntries(Object.entries(shape).map(([key, value]) => [key, value.optional()]));
}

const linkShape = {
  label: z.string().min(2).max(120),
  url: z.string().url().describe("URL completa do link de afiliado"),
  network: z.string().max(80).optional(),
};

const categoryShape = {
  name: z.string().min(2).max(120),
  slug: z.string().min(2).max(80).optional().describe("Slug opcional; gerado a partir do nome"),
  description: z.string().max(600).optional(),
};

const productShape = {
  name: z.string().min(2).max(160),
  slug: z.string().min(2).max(80).optional(),
  categoryId: z.string().min(1),
  affiliateLinkId: z.string().min(1),
  imageUrl: z.string().url().optional(),
  description: z.string().max(1200).optional(),
};

const promotionShape = {
  title: z.string().min(2).max(160),
  slug: z.string().min(2).max(80).optional(),
  description: z.string().max(2000).optional(),
  currentPriceCents: z.number().int().nonnegative().describe("Preço atual em centavos"),
  originalPriceCents: z.number().int().nonnegative().optional().describe("Preço original em centavos"),
  discountPercent: z.number().int().min(0).max(100).optional().describe("Calculado quando omitido"),
  couponCode: z.string().max(40).optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "EXPIRED"]).optional(),
  startsAt: z.string().describe("Início em ISO 8601"),
  endsAt: z.string().describe("Fim em ISO 8601"),
  productId: z.string().min(1),
  overridePriceCents: z.number().int().nonnegative().optional(),
  overrideUrl: z.string().url().optional(),
};

const updatePromotionShape = optionalShape(promotionShape);

export function createMcpServer(options: McpOptions): McpServer {
  const server = new McpServer(
    { name: "mimelie-promocoes", version: "0.1.0" },
    { instructions: "Gerencie links de afiliado, produtos, categorias e promoções da Mimelie. Use list_* antes de atualizar ou excluir para obter os IDs." },
  );

  const wrap = async (run: () => Promise<unknown>): Promise<ToolResult> => {
    try {
      return jsonResult(await run());
    } catch (error) {
      return errorResult(error);
    }
  };

  server.registerTool(
    "list_affiliate_links",
    { title: "Listar links de afiliado", description: "Lista os links de afiliado cadastrados.", inputSchema: {} },
    () => wrap(() => callApi(options, "/v1/admin/affiliate-links")),
  );
  server.registerTool(
    "create_affiliate_link",
    {
      title: "Criar link de afiliado",
      description: "Cadastra um link de afiliado que poderá ser usado por produtos promocionais.",
      inputSchema: linkShape,
    },
    (args) => wrap(() => callApi(options, "/v1/admin/affiliate-links", { method: "POST", body: JSON.stringify(args) })),
  );
  server.registerTool(
    "update_affiliate_link",
    {
      title: "Atualizar link de afiliado",
      description: "Atualiza rótulo, URL ou rede de um link de afiliado.",
      inputSchema: { ...idShape, ...optionalShape(linkShape) },
    },
    ({ id, ...patch }) =>
      wrap(() => callApi(options, `/v1/admin/affiliate-links/${id}`, { method: "PATCH", body: JSON.stringify(patch) })),
  );
  server.registerTool(
    "delete_affiliate_link",
    { title: "Excluir link de afiliado", description: "Exclui um link sem produtos vinculados.", inputSchema: idShape },
    ({ id }) => wrap(() => callApi(options, `/v1/admin/affiliate-links/${id}`, { method: "DELETE" })),
  );

  server.registerTool(
    "list_categories",
    { title: "Listar categorias", description: "Lista as categorias de promoções.", inputSchema: {} },
    () => wrap(() => callApi(options, "/v1/admin/categories")),
  );
  server.registerTool(
    "create_category",
    { title: "Criar categoria", description: "Cria uma categoria de promoções.", inputSchema: categoryShape },
    (args) => wrap(() => callApi(options, "/v1/admin/categories", { method: "POST", body: JSON.stringify(args) })),
  );
  server.registerTool(
    "update_category",
    {
      title: "Atualizar categoria",
      description: "Atualiza nome, slug ou descrição de uma categoria.",
      inputSchema: { ...idShape, ...optionalShape(categoryShape) },
    },
    ({ id, ...patch }) =>
      wrap(() => callApi(options, `/v1/admin/categories/${id}`, { method: "PATCH", body: JSON.stringify(patch) })),
  );
  server.registerTool(
    "delete_category",
    { title: "Excluir categoria", description: "Exclui uma categoria sem produtos vinculados.", inputSchema: idShape },
    ({ id }) => wrap(() => callApi(options, `/v1/admin/categories/${id}`, { method: "DELETE" })),
  );

  server.registerTool(
    "list_products",
    { title: "Listar produtos promocionais", description: "Lista os produtos usados em promoções.", inputSchema: {} },
    () => wrap(() => callApi(options, "/v1/admin/products")),
  );
  server.registerTool(
    "create_product",
    {
      title: "Criar produto promocional",
      description: "Cria um produto ligado a uma categoria e a um link de afiliado.",
      inputSchema: productShape,
    },
    (args) => wrap(() => callApi(options, "/v1/admin/products", { method: "POST", body: JSON.stringify(args) })),
  );
  server.registerTool(
    "update_product",
    {
      title: "Atualizar produto promocional",
      description: "Atualiza dados de um produto promocional.",
      inputSchema: { ...idShape, ...optionalShape(productShape) },
    },
    ({ id, ...patch }) =>
      wrap(() => callApi(options, `/v1/admin/products/${id}`, { method: "PATCH", body: JSON.stringify(patch) })),
  );
  server.registerTool(
    "delete_product",
    { title: "Excluir produto promocional", description: "Exclui um produto sem promoções vinculadas.", inputSchema: idShape },
    ({ id }) => wrap(() => callApi(options, `/v1/admin/products/${id}`, { method: "DELETE" })),
  );

  server.registerTool(
    "list_promotions",
    { title: "Listar promoções", description: "Lista todas as promoções, inclusive rascunhos.", inputSchema: {} },
    () => wrap(() => callApi(options, "/v1/admin/promotions")),
  );
  server.registerTool(
    "get_promotion",
    { title: "Consultar promoção", description: "Retorna uma promoção pelo ID.", inputSchema: idShape },
    ({ id }) => wrap(() => callApi(options, `/v1/admin/promotions/${id}`)),
  );
  server.registerTool(
    "create_promotion",
    {
      title: "Criar promoção",
      description: "Cria uma promoção em rascunho (padrão) ou já publicada.",
      inputSchema: promotionShape,
    },
    (args) => wrap(() => callApi(options, "/v1/admin/promotions", { method: "POST", body: JSON.stringify(args) })),
  );
  server.registerTool(
    "update_promotion",
    {
      title: "Atualizar promoção",
      description: "Atualiza campos de uma promoção existente.",
      inputSchema: { ...idShape, ...updatePromotionShape },
    },
    ({ id, ...patch }) =>
      wrap(() => callApi(options, `/v1/admin/promotions/${id}`, { method: "PATCH", body: JSON.stringify(patch) })),
  );
  server.registerTool(
    "delete_promotion",
    { title: "Excluir promoção", description: "Exclui uma promoção.", inputSchema: idShape },
    ({ id }) => wrap(() => callApi(options, `/v1/admin/promotions/${id}`, { method: "DELETE" })),
  );
  server.registerTool(
    "publish_promotion",
    { title: "Publicar promoção", description: "Publica uma promoção para o site público.", inputSchema: idShape },
    ({ id }) => wrap(() => callApi(options, `/v1/admin/promotions/${id}/publish`, { method: "POST" })),
  );
  server.registerTool(
    "unpublish_promotion",
    { title: "Despublicar promoção", description: "Volta a promoção para rascunho.", inputSchema: idShape },
    ({ id }) => wrap(() => callApi(options, `/v1/admin/promotions/${id}/unpublish`, { method: "POST" })),
  );

  return server;
}

export async function startStdio(options: McpOptions): Promise<void> {
  const server = createMcpServer(options);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
