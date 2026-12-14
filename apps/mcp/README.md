# @mimelie/mcp

Servidor MCP (Model Context Protocol) para agentes de IA operarem o painel de promoções da Mimelie.

- Transporte: **stdio**
- Autenticação: Bearer token (`MIMELIE_API_TOKEN`, igual ao `API_TOKEN` da API)
- API: `MIMELIE_API_URL` (padrão `http://localhost:8788`)

## Rodar

```bash
cd apps/mcp
cp .env.example .env
bun run src/index.ts
```

O processo fica em stdio: quem inicia é o cliente MCP (OpenCode, Claude Desktop, etc.).

## Plugar no OpenCode/Claude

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

No Claude Desktop o arquivo costuma ficar em `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) ou `%APPDATA%\\Claude\\claude_desktop_config.json` (Windows). No OpenCode, use a configuração de MCP do seu cliente.

## Ferramentas

| Ferramenta | O que faz |
| --- | --- |
| `list_affiliate_links` | lista links |
| `create_affiliate_link` | cria link |
| `update_affiliate_link` | atualiza link |
| `delete_affiliate_link` | exclui link sem produtos |
| `list_categories` | lista categorias |
| `create_category` | cria categoria |
| `update_category` | atualiza categoria |
| `delete_category` | exclui categoria sem produtos |
| `list_products` | lista produtos promocionais |
| `create_product` | cria produto ligado a categoria e link |
| `update_product` | atualiza produto |
| `delete_product` | exclui produto sem promoções |
| `list_promotions` | lista promoções (inclusive rascunhos) |
| `get_promotion` | detalha uma promoção |
| `create_promotion` | cria promoção |
| `update_promotion` | atualiza promoção |
| `delete_promotion` | exclui promoção |
| `publish_promotion` | publica no site |
| `unpublish_promotion` | volta para rascunho |

Preços são enviados em **centavos**. Datas em **ISO 8601**.

## Testes

```bash
cd apps/mcp
bun test
```

O teste sobe a API em memória com MongoDB de teste e valida `tools/list`, criação das quatro entidades, publicação e listagem pública.
