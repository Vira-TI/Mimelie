# @mimelie/api

Backend único da Mimelie: loja, promoções, painel e site público. Bun + Elysia + MongoDB.

## Rodar

```bash
cp .env.example .env
bun run dev        # http://localhost:8788
bun run seed       # dados de exemplo
```

O `.env` precisa de `API_TOKEN`, `ADMIN_PASSWORD` e `SESSION_SECRET`. Não há valores padrão para esses três.

## Endpoints públicos

| Método | Rota | Uso |
| --- | --- | --- |
| GET | `/v1/health` | saúde da API e do Mongo |
| GET | `/v1/catalog/products` | catálogo da loja |
| GET | `/v1/catalog/products/:slug` | produto da loja |
| GET | `/v1/categories` | categorias da loja |
| GET | `/v1/promotions` | promoções publicadas e dentro da validade |
| GET | `/v1/promotions/:slug` | detalhe da promoção |
| GET | `/go/:slug` | conta o clique e redireciona |
| GET | `/offers`, `/offers/:slug` | compatibilidade com a vitrine antiga |
| POST | `/v1/orders/checkout` | cria pedido e PIX |
| GET | `/v1/orders/:id` | pedido com `x-order-access-token` |
| POST | `/v1/newsletter` | inscrição na newsletter |
| GET | `/promocoes` | site público de promoções |
| GET | `/promocoes/categoria/:slug` | filtro por categoria |
| GET | `/promocoes/:slug` | página da promoção |

## Painel

Rotas em `/v1/admin/*`. Aceitam:

- cookie de sessão criado por `POST /v1/admin/login` com `ADMIN_PASSWORD`; ou
- `Authorization: Bearer <API_TOKEN>` para MCP e scripts.

Recursos: `affiliate-links`, `categories`, `products`, `promotions` (+ `publish`/`unpublish`), `store/categories`, `store/products`, `orders`, `newsletter`, `overview`.

## Coleções MongoDB

| Coleção | Conteúdo |
| --- | --- |
| `affiliate_links` | links de afiliado |
| `promo_categories` | categorias de promoções |
| `promo_products` | produtos promocionais ligados a categoria e link |
| `promotions` | promoções, status, período, cliques |
| `store_categories` | categorias da loja própria |
| `store_products` | produtos da loja com variações e estoque embutidos |
| `orders` | pedido com itens, PIX e envio embutidos |
| `newsletter_subscribers` | inscritos |
| `content_posts` | guias/conteúdo |
| `coupons` | cupons de checkout |

Índices únicos: slug de categorias/produtos/promoções, número de pedido, `payment.idempotencyKey`, e-mail da newsletter e código de cupom.

## Decisões

- IDs são UUID em string (`_id` = `id`), sem depender de ObjectId.
- Dinheiro sempre em centavos.
- Estoque é decrementado com `$inc` condicional; em falha, as alterações são revertidas.
- Promoção pública exige `status = PUBLISHED` e `startsAt <= agora <= endsAt`.
- Sem transações distribuídas: o fluxo é single-document/coleções com compensação simples.
