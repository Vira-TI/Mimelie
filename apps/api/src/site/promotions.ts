import type { PublicPromotion } from "../types";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function brl(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

const css = `
:root{color-scheme:light;--ink:#542a30;--muted:#765052;--paper:#fefbf3;--surface:#fff;--line:#eec0a2;--brand:#9f4d4d;--brand-dark:#7f3a3a;--soft:#fbebdc}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.5}
a{color:inherit}img{display:block;max-width:100%}
.wrap{width:min(1120px,calc(100% - 2rem));margin:0 auto}
header.site{position:sticky;top:0;z-index:10;background:color-mix(in srgb,var(--paper) 92%,transparent);backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}
header.site .wrap{display:flex;align-items:center;justify-content:space-between;gap:1rem;min-height:72px}
.brand{display:flex;align-items:center;gap:.65rem;text-decoration:none;font-weight:700;letter-spacing:-.02em}
.brand span.mark{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--ink);color:var(--paper);font-size:13px}
nav.site{display:flex;gap:1rem;font-size:12px;font-weight:600}
nav.site a{text-decoration:none;color:var(--muted)}nav.site a:hover{color:var(--brand)}
.hero{padding:4.5rem 0 2.5rem}.kicker{font-size:10px;font-weight:800;letter-spacing:.2em;text-transform:uppercase;color:var(--brand)}
h1{font-size:clamp(2.6rem,7vw,5rem);line-height:.92;letter-spacing:-.045em;margin:.8rem 0 1rem;font-weight:500}
.hero p{max-width:36rem;color:var(--muted);margin:0}
.chips{display:flex;flex-wrap:wrap;gap:.5rem;margin:2rem 0 0}
.chip{border:1px solid var(--line);border-radius:999px;padding:.55rem .95rem;text-decoration:none;font-size:11px;font-weight:700;background:var(--surface)}
.chip[aria-current="page"],.chip:hover{background:var(--ink);border-color:var(--ink);color:var(--paper)}
.grid{display:grid;gap:1.25rem;grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr));padding:1.5rem 0 4rem}
.card{display:flex;flex-direction:column;background:var(--surface);border:1px solid var(--line);border-radius:24px;overflow:hidden;text-decoration:none;transition:transform .2s,box-shadow .2s}
.card:hover{transform:translateY(-3px);box-shadow:0 24px 50px rgba(84,42,48,.12)}
.thumb{aspect-ratio:4/3;background:linear-gradient(135deg,var(--soft),#f3d0bd);display:grid;place-items:center;overflow:hidden;position:relative}
.thumb img{width:100%;height:100%;object-fit:cover}
.thumb .fallback{font-size:2rem;color:rgba(159,77,77,.45);font-weight:600}
.badge{position:absolute;left:1rem;top:1rem;background:var(--ink);color:#fff;border-radius:999px;padding:.35rem .65rem;font-size:10px;font-weight:800;letter-spacing:.08em}
.body{display:flex;flex-direction:column;gap:.4rem;padding:1.15rem 1.25rem 1.35rem;flex:1}
.meta{font-size:9px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:var(--brand)}
.title{font-size:1.35rem;line-height:1.15;font-weight:600;letter-spacing:-.02em;margin:0}
.prices{display:flex;align-items:baseline;gap:.6rem;margin-top:auto;padding-top:.9rem}
.price{font-size:1.1rem;font-weight:800}.old{font-size:.78rem;color:var(--muted);text-decoration:line-through}
.coupon{align-self:flex-start;margin-top:.5rem;background:#f3d0bd;border-radius:999px;padding:.3rem .7rem;font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
.empty{background:var(--soft);border-radius:28px;padding:4rem 1.5rem;text-align:center;margin:1.5rem 0 4rem}
.empty h2{font-size:2.2rem;margin:0 0 .5rem;font-weight:500}.empty p{color:var(--muted);margin:0}
.detail{display:grid;gap:2rem;grid-template-columns:1.05fr .95fr;padding:2.5rem 0 4rem;align-items:start}
.detail .thumb{border-radius:28px;min-height:360px;border:1px solid var(--line)}
.detail .panel{background:var(--surface);border:1px solid var(--line);border-radius:28px;padding:2rem}
.detail h1{font-size:clamp(2.2rem,5vw,3.7rem);margin:.6rem 0 1rem}
.detail .about{color:var(--muted);white-space:pre-line;font-size:.92rem;line-height:1.75}
.cta{display:block;text-align:center;background:var(--ink);color:#fff;text-decoration:none;border-radius:999px;padding:1rem 1.25rem;font-size:12px;font-weight:800;margin-top:1.5rem}
.cta:hover{background:var(--brand)}
.back{display:inline-block;margin-top:1.25rem;font-size:12px;font-weight:700;border-bottom:1px solid var(--ink);text-decoration:none}
.note{font-size:10px;line-height:1.7;color:var(--muted);margin-top:1rem}
footer.site{border-top:1px solid var(--line);padding:2rem 0;color:var(--muted);font-size:11px}
footer.site .wrap{display:flex;flex-wrap:wrap;gap:1rem;justify-content:space-between}
@media (max-width:760px){.detail{grid-template-columns:1fr}.detail .thumb{min-height:240px}.hero{padding:3rem 0 1.5rem}nav.site{display:none}}
`;

function layout(title: string, body: string, config: { storeOrigin: string; panelOrigin: string }): string {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#fefbf3">
<title>${escapeHtml(title)}</title>
<meta name="description" content="Promoções selecionadas pela Mimelie, com preço conferido e link direto para a loja parceira.">
<style>${css}</style>
</head>
<body>
<header class="site"><div class="wrap">
<a class="brand" href="/promocoes"><span class="mark">M</span>Mimelie promoções</a>
<nav class="site"><a href="/promocoes">Todas</a><a href="${escapeHtml(config.storeOrigin)}">Loja</a><a href="${escapeHtml(config.panelOrigin)}/admin/">Painel</a></nav>
</div></header>
${body}
<footer class="site"><div class="wrap"><span>Mimelie · curadoria de promoções</span><span>Podemos receber comissão pelos links, sem custo extra para você.</span></div></footer>
</body>
</html>`;
}

function promoCard(promotion: PublicPromotion): string {
  const image = promotion.product.imageUrl
    ? `<img src="${escapeHtml(promotion.product.imageUrl)}" alt="${escapeHtml(promotion.product.name)}" loading="lazy">`
    : `<span class="fallback">${escapeHtml(promotion.product.name.slice(0, 1))}</span>`;
  return `<a class="card" href="/promocoes/${escapeHtml(promotion.slug)}">
<div class="thumb">${image}${promotion.discountPercent ? `<span class="badge">-${promotion.discountPercent}%</span>` : ""}</div>
<div class="body">
<p class="meta">${escapeHtml(promotion.category.name)} · ${escapeHtml(promotion.linkLabel)}</p>
<h2 class="title">${escapeHtml(promotion.title)}</h2>
<div class="prices"><strong class="price">${brl(promotion.currentPriceCents)}</strong>${promotion.originalPriceCents ? `<span class="old">${brl(promotion.originalPriceCents)}</span>` : ""}</div>
${promotion.couponCode ? `<span class="coupon">Cupom ${escapeHtml(promotion.couponCode)}</span>` : ""}
</div></a>`;
}

export function renderPromotionList(
  promotions: PublicPromotion[],
  categories: Array<{ name: string; slug: string }>,
  activeCategory: string | undefined,
  config: { storeOrigin: string; panelOrigin: string },
): string {
  const chips = [
    `<a class="chip" href="/promocoes"${activeCategory ? "" : ' aria-current="page"'}>Todas</a>`,
    ...categories.map(
      (category) =>
        `<a class="chip" href="/promocoes/categoria/${escapeHtml(category.slug)}"${activeCategory === category.slug ? ' aria-current="page"' : ""}>${escapeHtml(category.name)}</a>`,
    ),
  ].join("");
  const grid = promotions.length
    ? `<div class="grid">${promotions.map(promoCard).join("")}</div>`
    : `<div class="empty"><h2>Nada por aqui ainda.</h2><p>Novas promoções entram ao longo da semana. Volte em breve.</p></div>`;
  const body = `<main class="wrap">
<section class="hero"><p class="kicker">Curadoria Mimelie</p><h1>Achados com preço conferido.</h1><p>Promoções escolhidas a dedo. O botão leva direto à loja parceira e a compra acontece lá.</p><div class="chips">${chips}</div></section>
${grid}
</main>`;
  return layout("Promoções · Mimelie", body, config);
}

export function renderPromotionDetail(
  promotion: PublicPromotion,
  config: { storeOrigin: string; panelOrigin: string },
): string {
  const image = promotion.product.imageUrl
    ? `<img src="${escapeHtml(promotion.product.imageUrl)}" alt="${escapeHtml(promotion.product.name)}">`
    : `<span class="fallback">${escapeHtml(promotion.product.name.slice(0, 1))}</span>`;
  const body = `<main class="wrap">
<div class="detail">
<div class="thumb">${image}</div>
<section class="panel">
<p class="meta">${escapeHtml(promotion.category.name)} · ${escapeHtml(promotion.linkLabel)}</p>
<h1>${escapeHtml(promotion.title)}</h1>
<div class="prices"><strong class="price" style="font-size:1.8rem">${brl(promotion.currentPriceCents)}</strong>${promotion.originalPriceCents ? `<span class="old">${brl(promotion.originalPriceCents)}</span>` : ""}${promotion.discountPercent ? `<span class="coupon">-${promotion.discountPercent}%</span>` : ""}</div>
${promotion.couponCode ? `<p class="coupon">Use o cupom ${escapeHtml(promotion.couponCode)}</p>` : ""}
<p class="about">${escapeHtml(promotion.description)}</p>
<a class="cta" href="/go/${escapeHtml(promotion.slug)}" rel="nofollow sponsored noopener">Ver promoção na loja ↗</a>
<a class="back" href="/promocoes">← Voltar para as promoções</a>
<p class="note">Preço e disponibilidade conferidos na publicação. A compra acontece no site da loja parceira. Podemos receber comissão por este link.</p>
</section>
</div>
</main>`;
  return layout(`${promotion.title} · Mimelie`, body, config);
}

export function renderNotFound(
  config: { storeOrigin: string; panelOrigin: string },
): string {
  const body = `<main class="wrap"><div class="empty"><h2>Promoção não encontrada.</h2><p>Ela pode ter expirado ou saído do ar.</p><p style="margin-top:1.5rem"><a class="chip" href="/promocoes">Ver promoções ativas</a></p></div></main>`;
  return layout("Promoção não encontrada · Mimelie", body, config);
}
