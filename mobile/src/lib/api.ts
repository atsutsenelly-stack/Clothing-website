import * as SecureStore from "expo-secure-store";

import { API_URL } from "./config";

/**
 * API client for the mobile app.
 * - Sends `X-Client-Type: mobile`, so the API returns tokens in the body instead of cookies.
 * - The short-lived access token is kept in memory only; the refresh token is kept in the
 *   device keychain/keystore (expo-secure-store), never in plain storage.
 * - On a 401 it rotates the refresh token once and retries.
 */
const REFRESH_KEY = "nellyshop.refresh";
let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;
let onSessionExpired: (() => void) | null = null;

export class ApiError extends Error {
  constructor(public status: number, message: string, public fields: { field: string | null; message: string }[] = []) {
    super(message);
  }
  fieldError(name: string) {
    return this.fields.find((f) => f.field === name || f.field?.endsWith(`.${name}`))?.message;
  }
}

export type Tokens = { access_token: string | null; refresh_token: string | null };

export async function saveTokens(t: Tokens) {
  accessToken = t.access_token;
  if (t.refresh_token) await SecureStore.setItemAsync(REFRESH_KEY, t.refresh_token);
}

export async function clearTokens() {
  accessToken = null;
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}

export const storedRefreshToken = () => SecureStore.getItemAsync(REFRESH_KEY);

export async function hasStoredSession() {
  return !!(await SecureStore.getItemAsync(REFRESH_KEY));
}

export function setSessionExpiredHandler(fn: (() => void) | null) {
  onSessionExpired = fn;
}

async function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    const stored = await SecureStore.getItemAsync(REFRESH_KEY);
    if (!stored) return false;
    try {
      const res = await fetch(`${API_URL}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", "X-Client-Type": "mobile" },
        body: JSON.stringify({ refresh_token: stored }),
      });
      if (!res.ok) {
        if (res.status === 401) await clearTokens();
        return false;
      }
      await saveTokens(await res.json());
      return true;
    } catch {
      return false; // offline: keep the stored token and try again later
    }
  })();
  try {
    return await refreshing;
  } finally {
    refreshing = null;
  }
}

/** Use a stored session at start-up (gets a fresh access token). */
export const restoreSession = refresh;

type Options = { method?: string; body?: unknown; auth?: boolean; retry?: boolean };

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json", "X-Client-Type": "mobile" };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (accessToken && opts.auth !== false) headers.Authorization = `Bearer ${accessToken}`;

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1${path}`, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch {
    throw new ApiError(0, "Can't reach NellyShop. Check your internet connection and try again.");
  }

  if (res.status === 401 && opts.retry !== false && opts.auth !== false && !path.startsWith("/auth/")) {
    if (await refresh()) return api<T>(path, { ...opts, retry: false });
    onSessionExpired?.();
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const d = (data ?? {}) as { detail?: unknown; errors?: { field: string | null; message: string }[] };
    throw new ApiError(res.status, typeof d.detail === "string" ? d.detail : "Something went wrong. Please try again.", d.errors ?? []);
  }
  return data as T;
}

export function errorText(e: unknown, fallback = "Something went wrong. Please try again.") {
  return e instanceof ApiError ? e.message : fallback;
}
