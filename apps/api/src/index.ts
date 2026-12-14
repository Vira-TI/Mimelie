import { loadConfig } from "./config";
import { connectMongo } from "./db";
import { createApp } from "./app";

const config = loadConfig();
const mongo = await connectMongo(config.mongodbUri, config.mongodbDb);
const app = createApp({ db: mongo.db, config });

const server = Bun.serve({
  port: config.port,
  hostname: config.host,
  fetch: app.fetch,
});

console.log(`Mimelie API on ${server.url}`);
console.log(`Promoções em ${config.publicBaseUrl}/promocoes`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void server.stop(true).then(() => mongo.close()).finally(() => process.exit(0));
  });
}
