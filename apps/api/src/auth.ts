import { createHmac, timingSafeEqual } from "node:crypto";
import type { AppConfig } from "./config";

export const SESSION_COOKIE = "mimelie_admin";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

function sign(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function createSessionToken(config: AppConfig, now = Date.now()): string {
  const expiresAt = String(now + SESSION_TTL_MS);
  return `${expiresAt}.${sign(expiresAt, config.sessionSecret)}`;
}

export function verifySessionToken(
  token: string | undefined,
  config: AppConfig,
  now = Date.now(),
): boolean {
  if (!token) return false;
  const [expiresAt, signature] = token.split(".");
  if (!expiresAt || !signature) return false;
  const expires = Number(expiresAt);
  if (!Number.isFinite(expires) || expires < now) return false;
  const expected = sign(expiresAt, config.sessionSecret);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function isAdminRequest(request: Request, config: AppConfig): boolean {
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = authorization.toLowerCase().startsWith("bearer ")
    ? authorization.slice(7).trim()
    : "";
  const headerToken = request.headers.get("x-admin-token") ?? "";
  if (bearer && safeEqual(bearer, config.apiToken)) return true;
  if (headerToken && safeEqual(headerToken, config.apiToken)) return true;
  return verifySessionToken(readCookie(request, SESSION_COOKIE), config);
}

export function sessionCookie(token: string, config: AppConfig): string {
  const secure = config.environment === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_MS / 1000}${secure}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
