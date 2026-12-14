export type AppConfig = {
  port: number;
  host: string;
  mongodbUri: string;
  mongodbDb: string;
  apiToken: string;
  adminPassword: string;
  sessionSecret: string;
  publicBaseUrl: string;
  storeOrigin: string;
  panelOrigin: string;
  pixKey: string;
  pixMerchantName: string;
  pixMerchantCity: string;
  freeShippingAboveCents: number;
  standardShippingCents: number;
  panelDist: string;
  environment: "development" | "production" | "test";
};

type Env = Record<string, string | undefined>;

function required(env: Env, key: string, fallback?: string): string {
  const value = env[key]?.trim() || fallback;
  if (!value) {
    throw new Error(`Missing environment variable ${key}.`);
  }
  return value;
}

function numberFrom(env: Env, key: string, fallback: number): number {
  const raw = env[key];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function loadConfig(env: Env = process.env): AppConfig {
  const environment =
    env.NODE_ENV === "production"
      ? "production"
      : env.NODE_ENV === "test"
        ? "test"
        : "development";
  return {
    port: numberFrom(env, "PORT", 8788),
    host: env.HOST ?? "0.0.0.0",
    mongodbUri: required(env, "MONGODB_URI", "mongodb://127.0.0.1:27017"),
    mongodbDb: env.MONGODB_DB?.trim() || "mimelie",
    apiToken: required(env, "API_TOKEN"),
    adminPassword: required(env, "ADMIN_PASSWORD"),
    sessionSecret: required(env, "SESSION_SECRET"),
    publicBaseUrl: (env.PUBLIC_BASE_URL ?? "http://localhost:8788").replace(/\/+$/, ""),
    storeOrigin: (env.STORE_ORIGIN ?? "http://localhost:3000").replace(/\/+$/, ""),
    panelOrigin: (env.PANEL_ORIGIN ?? "http://localhost:5174").replace(/\/+$/, ""),
    pixKey: env.PIX_KEY ?? "dev@mimelie.local",
    pixMerchantName: env.PIX_MERCHANT_NAME ?? "MIMELIE",
    pixMerchantCity: env.PIX_MERCHANT_CITY ?? "SAO PAULO",
    freeShippingAboveCents: numberFrom(env, "FREE_SHIPPING_ABOVE_CENTS", 19900),
    standardShippingCents: numberFrom(env, "STANDARD_SHIPPING_CENTS", 1990),
    panelDist: env.PANEL_DIST ?? new URL("../../admin/dist", import.meta.url).pathname,
    environment,
  };
}
