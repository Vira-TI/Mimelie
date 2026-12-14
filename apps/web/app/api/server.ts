import 'server-only';

function apiBase(): string {
  return process.env.API_INTERNAL_URL ?? 'http://localhost:8788';
}

export async function backendFetch(path: string, init: RequestInit = {}) {
  const headers = {
    'content-type': 'application/json',
    ...init.headers,
  };
  return fetch(`${apiBase()}/v1${path}`, { ...init, headers });
}

export async function backendProxy(path: string, init: RequestInit) {
  return fetch(`${apiBase()}/v1${path}`, init);
}
