import { useAuthStore } from "@/store/useAuthStore";
import { requireEnvUrl } from "@/lib/env";

const API_BASE = requireEnvUrl("NEXT_PUBLIC_API_BASE_URL", process.env.NEXT_PUBLIC_API_BASE_URL);

interface RequestOptions extends RequestInit {
  skipAuthRetry?: boolean;
}

async function rawRequest(path: string, options: RequestOptions = {}) {
  const { accessToken } = useAuthStore.getState();
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...options.headers,
  };

  return fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include", // sends the httpOnly refresh cookie
  });
}

export async function apiRequest(path: string, options: RequestOptions = {}) {
  let res = await rawRequest(path, options);

  if (res.status === 401 && !options.skipAuthRetry) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      res = await rawRequest(path, { ...options, skipAuthRetry: true });
    }
  }

  return res;
}

let refreshPromise: Promise<boolean> | null = null;

export function tryRefresh(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });

      if (!res.ok) {
        useAuthStore.getState().clearAuth();
        return false;
      }

      const data = await res.json();
      useAuthStore.getState().setAuth(data.user, data.access_token);
      return true;
    } catch {
      useAuthStore.getState().clearAuth();
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}