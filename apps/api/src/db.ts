import { MongoClient, type MongoClientOptions } from "mongodb";
import type { Database } from "./types";

export type MongoConnection = {
  client: MongoClient;
  db: Database;
  close(): Promise<void>;
  dropDatabase(): Promise<boolean>;
};

export async function connectMongo(
  uri: string,
  dbName: string,
  options: MongoClientOptions = {},
): Promise<MongoConnection> {
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 10_000,
    ...options,
  });
  await client.connect();
  const mongoDb = client.db(dbName);
  const db: Database = {
    affiliateLinks: mongoDb.collection("affiliate_links"),
    promoCategories: mongoDb.collection("promo_categories"),
    promoProducts: mongoDb.collection("promo_products"),
    promotions: mongoDb.collection("promotions"),
    storeCategories: mongoDb.collection("store_categories"),
    storeProducts: mongoDb.collection("store_products"),
    orders: mongoDb.collection("orders"),
    newsletter: mongoDb.collection("newsletter_subscribers"),
    contentPosts: mongoDb.collection("content_posts"),
    coupons: mongoDb.collection("coupons"),
    shippingZones: mongoDb.collection("shipping_zones"),
    counters: mongoDb.collection("counters"),
  };
  await ensureIndexes(db);
  return {
    client,
    db,
    close: () => client.close(),
    dropDatabase: () => mongoDb.dropDatabase(),
  };
}

export async function ensureIndexes(db: Database): Promise<void> {
  await Promise.all([
    db.affiliateLinks.createIndex({ label: 1 }),
    db.promoCategories.createIndex({ slug: 1 }, { unique: true }),
    db.promoProducts.createIndex({ slug: 1 }, { unique: true }),
    db.promoProducts.createIndex({ categoryId: 1 }),
    db.promoProducts.createIndex({ affiliateLinkId: 1 }),
    db.promotions.createIndex({ slug: 1 }, { unique: true }),
    db.promotions.createIndex({ productId: 1 }),
    db.promotions.createIndex({ status: 1, startsAt: 1, endsAt: 1 }),
    db.storeCategories.createIndex({ slug: 1 }, { unique: true }),
    db.storeProducts.createIndex({ slug: 1 }, { unique: true }),
    db.storeProducts.createIndex({ status: 1, categoryId: 1 }),
    db.orders.createIndex({ number: 1 }, { unique: true }),
    db.orders.createIndex({ "payment.idempotencyKey": 1 }, { unique: true }),
    db.orders.createIndex({ createdAt: -1 }),
    db.newsletter.createIndex({ email: 1 }, { unique: true }),
    db.contentPosts.createIndex({ slug: 1 }, { unique: true }),
    db.coupons.createIndex({ code: 1 }, { unique: true }),
    db.shippingZones.createIndex({ active: 1, cepStart: 1, cepEnd: 1 }),
  ]);
}
