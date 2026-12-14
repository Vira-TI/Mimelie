import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiData } from "../api/client";

export const ADMIN_KEYS = {
  session: ["admin", "session"] as const,
  overview: ["admin", "overview"] as const,
  links: ["admin", "links"] as const,
  categories: ["admin", "categories"] as const,
  products: ["admin", "products"] as const,
  promotions: ["admin", "promotions"] as const,
  storeCategories: ["admin", "store-categories"] as const,
  storeProducts: ["admin", "store-products"] as const,
  orders: ["admin", "orders"] as const,
};

export function useSession() {
  return useQuery({
    queryKey: ADMIN_KEYS.session,
    queryFn: () => api<{ authenticated: boolean }>("/v1/admin/session"),
    retry: false,
    staleTime: 30_000,
  });
}

export function useLogin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (password: string) =>
      api<{ authenticated: boolean }>("/v1/admin/login", {
        method: "POST",
        body: JSON.stringify({ password }),
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: ADMIN_KEYS.session }),
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ authenticated: boolean }>("/v1/admin/logout", { method: "POST" }),
    onSuccess: () => client.clear(),
  });
}

export function useResource<T>(key: readonly unknown[], path: string) {
  return useQuery({
    queryKey: key,
    queryFn: () => apiData<T[]>(path),
  });
}

export function useSaveResource(path: string, key: readonly unknown[]) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: unknown }) =>
      apiData<unknown>(id ? `${path}/${id}` : path, {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
}

export function useDeleteResource(path: string, key: readonly unknown[]) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`${path}/${id}`, { method: "DELETE" }),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
}

export function useAction(path: string, key: readonly unknown[]) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, body }: { id: string; action: string; body?: unknown }) =>
      apiData<unknown>(`${path}/${id}/${action}`, {
        method: "POST",
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
}

export function useOverview() {
  return useQuery({
    queryKey: ADMIN_KEYS.overview,
    queryFn: () => apiData<import("../types").Overview>("/v1/admin/overview"),
  });
}
