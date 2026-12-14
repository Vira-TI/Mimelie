# ADR 0002 — Um único backend em Bun, Elysia e MongoDB

- **Status:** aceito
- **Data:** 2026-12-14
- **Substitui:** [ADR 0001](0001-100-cloudflare.md) para decisões de plataforma de runtime e banco.

## Contexto

A Mimelie nasceu com dois recortes de produto (loja de vendas e portal de promoções) e uma arquitetura 100% Cloudflare.

O produto é um só: a loja, o site de promoções e o painel compartilham catálogo, marcas e operação. Manter dois backends ou dois bancos cria duplicidade de cadastro, divergência de preço e retrabalho de manutenção.

## Decisão

- Um único backend em **Bun + Elysia** (`apps/api`), servindo vendas e promoções.
- **MongoDB** como banco principal das duas frentes.
- Um único painel (`apps/admin`) para promoções, catálogo da loja e pedidos.
- A loja Next continua como frontend, consumindo a mesma API.
- O site público de promoções é servido pelo próprio Elysia.
- MCP em TypeScript para agentes operarem o painel pela API.
- Fora de escopo: WhatsApp, grupos, Telegram, Instagram, Facebook, rotinas de envio, comunidade, conciliação, publicação externa e analytics.

## Consequências

- A migração de dados do D1 antigo não é automática. Como o ambiente Cloudflare foi removido, o serviço nasce com MongoDB e um seed de desenvolvimento.
- O deploy deixa de ser Workers/Cloudflare e passa a ser responsabilidade de uma task de infraestrutura (processo Bun + MongoDB gerenciado).
- O CI precisa de um serviço MongoDB e do runtime Bun.
- A loja e as promoções passam a compartilhar o mesmo modelo de produto e de pedido, o que reduz duplicidade e permite evoluir os dois sites juntos.
