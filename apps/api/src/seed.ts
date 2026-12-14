import { loadConfig } from "./config";
import { connectMongo } from "./db";
import { newId, now } from "./helpers";
import { defaultShippingZones } from "./shipping";
import { discountFromPrices } from "@mimelie/contracts";

const config = loadConfig();
const mongo = await connectMongo(config.mongodbUri, config.mongodbDb);
const { db } = mongo;
const stamp = now();

const category = await db.storeCategories.findOne({ slug: "cilios" });
const storeCategoryId = category?.id ?? newId();
if (!category) {
  await db.storeCategories.insertOne({
    _id: storeCategoryId,
    id: storeCategoryId,
    name: "Cílios",
    slug: "cilios",
    position: 1,
    createdAt: stamp,
    updatedAt: stamp,
  });
}

const storeProducts = [
  { name: "Curva de Caramelo", slug: "curva-de-caramelo", priceCents: 4990, sku: "CIL-CURVA-01" },
  { name: "Nuvem de Cacau", slug: "nuvem-de-cacau", priceCents: 5590, sku: "CIL-NUVEM-01" },
  { name: "Laço de Rosas", slug: "laco-de-rosas", priceCents: 5990, sku: "CIL-LACO-01" },
];

for (const item of storeProducts) {
  const existing = await db.storeProducts.findOne({ slug: item.slug });
  if (existing) continue;
  const id = newId();
  await db.storeProducts.insertOne({
    _id: id,
    id,
    slug: item.slug,
    name: item.name,
    shortDescription: "Exemplo de produto da coleção Mimelie.",
    categoryId: storeCategoryId,
    status: "ACTIVE",
    images: [],
    variants: [
      { id: newId(), name: "Natural", sku: item.sku, priceCents: item.priceCents, stock: 25, active: true },
    ],
    publishedAt: stamp,
    createdAt: stamp,
    updatedAt: stamp,
  });
}

for (const zone of defaultShippingZones) {
  const existing = await db.shippingZones.findOne({ name: zone.name });
  if (existing) continue;
  await db.shippingZones.insertOne({
    _id: zone.id,
    ...zone,
    createdAt: stamp,
    updatedAt: stamp,
  });
}

const promoCategory = await db.promoCategories.findOne({ slug: "achados" });
const promoCategoryId = promoCategory?.id ?? newId();
if (!promoCategory) {
  await db.promoCategories.insertOne({
    _id: promoCategoryId,
    id: promoCategoryId,
    name: "Achados",
    slug: "achados",
    description: "Exemplos de promoções para desenvolvimento.",
    createdAt: stamp,
    updatedAt: stamp,
  });
}

const link = await db.affiliateLinks.findOne({ label: "Loja de exemplo" });
const linkId = link?.id ?? newId();
if (!link) {
  await db.affiliateLinks.insertOne({
    _id: linkId,
    id: linkId,
    label: "Loja de exemplo",
    url: "https://example.com/produto",
    network: "exemplo",
    createdAt: stamp,
    updatedAt: stamp,
  });
}

const promoProduct = await db.promoProducts.findOne({ slug: "mascara-de-exemplo" });
const promoProductId = promoProduct?.id ?? newId();
if (!promoProduct) {
  await db.promoProducts.insertOne({
    _id: promoProductId,
    id: promoProductId,
    name: "Máscara de exemplo",
    slug: "mascara-de-exemplo",
    categoryId: promoCategoryId,
    affiliateLinkId: linkId,
    description: "Produto fictício usado pelo seed de desenvolvimento.",
    createdAt: stamp,
    updatedAt: stamp,
  });
}

const promotion = await db.promotions.findOne({ slug: "mascara-de-exemplo-com-desconto" });
if (!promotion) {
  const id = newId();
  const currentPriceCents = 3990;
  const originalPriceCents = 5990;
  await db.promotions.insertOne({
    _id: id,
    id,
    title: "Máscara de exemplo com desconto",
    slug: "mascara-de-exemplo-com-desconto",
    description: "Promoção fictícia criada pelo seed. Edite ou exclua no painel.",
    currentPriceCents,
    originalPriceCents,
    discountPercent: discountFromPrices(currentPriceCents, originalPriceCents),
    couponCode: "EXEMPLO10",
    status: "PUBLISHED",
    startsAt: new Date(stamp.getTime() - 60_000),
    endsAt: new Date(stamp.getTime() + 30 * 86_400_000),
    productId: promoProductId,
    clicks: 0,
    createdAt: stamp,
    updatedAt: stamp,
  });
}

await mongo.close();
console.log("Seed de desenvolvimento aplicado.");
console.log(`Promoções: ${config.publicBaseUrl}/promocoes`);
console.log(`Painel: ${config.panelOrigin}/admin/`);
