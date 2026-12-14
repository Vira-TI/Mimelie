import type { z } from "zod";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code = "REQUEST_ERROR",
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new ApiError(400, message, "BAD_REQUEST", details);
export const unauthorized = (message = "Faça login para continuar.") =>
  new ApiError(401, message, "UNAUTHORIZED");
export const notFound = (message = "Registro não encontrado.") =>
  new ApiError(404, message, "NOT_FOUND");
export const conflict = (message: string, details?: unknown) =>
  new ApiError(409, message, "CONFLICT", details);

export async function readJson<S extends z.ZodTypeAny>(request: Request, schema: S): Promise<z.output<S>> {
  const raw = await request.json().catch(() => {
    throw badRequest("Envie um JSON válido.");
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new ApiError(
      422,
      first ? `${first.path.join(".") || "campo"}: ${first.message}` : "Dados inválidos.",
      "VALIDATION_ERROR",
      parsed.error.flatten(),
    );
  }
  return parsed.data;
}

export function parseQuery<S extends z.ZodTypeAny>(url: URL, schema: S): z.output<S> {
  const raw: Record<string, string> = {};
  for (const [key, value] of url.searchParams) {
    if (!(key in raw)) raw[key] = value;
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new ApiError(
      422,
      first ? `${first.path.join(".") || "campo"}: ${first.message}` : "Filtro inválido.",
      "VALIDATION_ERROR",
      parsed.error.flatten(),
    );
  }
  return parsed.data;
}

export function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json(
      { error: error.code, message: error.message, details: error.details },
      { status: error.status },
    );
  }
  console.error(error);
  return Response.json(
    { error: "INTERNAL_ERROR", message: "Não foi possível concluir esta ação." },
    { status: 500 },
  );
}
