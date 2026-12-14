# Mimelie

Loja própria e curadoria de promoções no mesmo projeto, com um único backend em **Bun + Elysia + MongoDB**.

O site de vendas (Next.js) e o site de promoções usam a mesma API e o mesmo banco. O painel administra links de afiliado, produtos promocionais, categorias, promoções, produtos da loja e pedidos. Não há mais Cloudflare, D1, Worker, fila, KV, R2 ou integração de envio em grupos/WhatsApp.

## Stack

| Aplicação | Stack | Responsabilidade |
| --- | --- | --- |
| `apps/api` | Bun + Elysia + MongoDB | API REST, site público de promoções e redirecionamento de clique |
| `apps/web` | Next.js 16 | loja própria: catálogo, produto, checkout PIX e acompanhamento do pedido |
| `apps/admin` | React + Vite + design system | painel de promoções, catálogo da loja e pedidos |
| `apps/mcp` | TypeScript + MCP SDK | ferramentas para agentes de IA operarem o painel por API |
| `packages/contracts` | Zod | contratos compartilhados da API, painel e loja |
| `packages/domain` | TypeScript | regras de desconto, estoque e transição de pedido |
| `packages/ui`, `packages/design-system`, `packages/query` | React | formatação, componentes e cache do painel |

```text
apps/api (Bun/Elysia, :8788)
├─ /v1/...              API pública (loja, promoções, pedidos, newsletter)
├─ /v1/admin/...        API do painel (Bearer token ou cookie de sessão)
├─ /promocoes           site público de promoções
├─ /go/:slug            redireciona e conta o clique
└─ /admin/              painel compilado (quando PANEL_DIST existe)

apps/web (Next, :3000)  → consome /v1 via API_INTERNAL_URL
apps/admin (Vite, :5174) → consome /v1 via proxy local
apps/mcp                → consome /v1/admin com API_TOKEN
```

MongoDB é o banco principal de vendas e promoções. As coleções ficam em `apps/api/src/db.ts` e os tipos em `apps/api/src/types.ts`.

## Rodando localmente

Pré-requisitos: Bun 1.4+, Node 22+, pnpm 10+ e MongoDB 7. Sem Docker, use um `mongod` local em `mongodb://127.0.0.1:27017`.

```bash
corepack pnpm install
docker compose up -d mongo          # ou um mongod local
cp apps/api/.env.example apps/api/.env
cp apps/mcp/.env.example apps/mcp/.env
```

Edite `apps/api/.env` com uma senha de painel, um token de API e um segredo de sessão. Nunca comite esses arquivos.

```bash
pnpm seed        # dados de exemplo, incluindo zonas de frete (opcional)
pnpm dev         # API :8788, loja :3000 e painel :5174
```

- API: `http://localhost:8788/v1/health`
- Site de promoções: `http://localhost:8788/promocoes`
- Loja: `http://localhost:3000`
- Painel: `http://localhost:5174/admin/` (dev) ou `http://localhost:8788/admin/` depois de `pnpm build`

Entre no painel com `ADMIN_PASSWORD`. A sessão fica em cookie HttpOnly assinado por `SESSION_SECRET`.

### Promoções

1. Cadastre um **link de afiliado**.
2. Crie uma **categoria** e um **produto promocional** ligado à categoria e ao link.
3. Crie a **promoção** com título, preço atual/original em centavos, desconto, cupom, status e período.
4. Publique. A promoção aparece em `/promocoes` somente entre `startsAt` e `endsAt` e some ao expirar.
5. O botão do site chama `/go/:slug`, contabiliza o clique e redireciona para o link (ou para a URL alternativa da promoção).

Pedidos da loja usam PIX copia e cola, frete por faixa de CEP na coleção `shipping_zones` (seed com as cinco regiões e fallback de R$ 19,90), baixa de estoque e acompanhamento por token. Dentro de cada região, o frete fica grátis acima de R$ 150,00; fora das faixas vale o fallback. A confirmação do PIX é manual no painel.

## MCP para agentes de IA

O servidor MCP usa transporte stdio e autentica na API com `MIMELIE_API_TOKEN` (o mesmo `API_TOKEN`).

```bash
cd apps/mcp
bun run src/index.ts
```

Configuração no OpenCode/Claude Desktop:

```json
{
  "mcpServers": {
    "mimelie-promocoes": {
      "command": "bun",
      "args": ["run", "/caminho/para/Mimelie/apps/mcp/src/index.ts"],
      "env": {
        "MIMELIE_API_URL": "http://localhost:8788",
        "MIMELIE_API_TOKEN": "o-mesmo-API_TOKEN-da-api"
      }
    }
  }
}
```

Ferramentas: listar/criar/atualizar/excluir links, categorias, produtos promocionais e promoções; consultar promoção; publicar e despublicar. Detalhes em `apps/mcp/README.md`.

## Checks

```bash
pnpm typecheck
pnpm test
pnpm build
```

O CI (`.github/workflows/ci.yml`) sobe MongoDB 7 como serviço, instala com pnpm, configura Bun e roda os três comandos. Os testes da API e do MCP usam `MONGODB_TEST_URI` no CI e `mongodb-memory-server` localmente.

## Variáveis principais

| Variável | Uso |
| --- | --- |
| `MONGODB_URI`, `MONGODB_DB` | conexão e nome do banco |
| `API_TOKEN` | Bearer do MCP e de scripts |
| `ADMIN_PASSWORD` | senha do painel |
| `SESSION_SECRET` | assinatura do cookie do painel |
| `PUBLIC_BASE_URL` | URL pública da API/site de promoções |
| `STORE_ORIGIN`, `PANEL_ORIGIN` | origens liberadas no CORS |
| `PIX_KEY`, `PIX_MERCHANT_NAME`, `PIX_MERCHANT_CITY` | PIX copia e cola |
| `API_INTERNAL_URL` | endereço da API usado pela loja Next |

## Escopo e limites

- Sem deploy, sem Cloudflare e sem wrangler nesta versão. A publicação do serviço fica para uma task de infraestrutura.
- Sem integração de WhatsApp, Telegram, Instagram, Facebook, grupos, rotinas de envio, comunidade, conciliação, publicação externa ou analytics.
- Newsletter e e-mail continuam no escopo, mas o envio transacional ainda não está conectado a um provedor nesta versão.
- A loja Next continua como frontend separado do backend, mas usa o mesmo banco e a mesma API de promoções.
