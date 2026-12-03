"use client";

import type { FieldError } from "./types";

/**
 * Browser API client. Requests go to /api/v1/* on the storefront's own origin; Next.js
 * rewrites them to the FastAPI backend, so auth cookies stay first-party and httpOnly.
 * Writes carry the double-submit CSRF token; a 401 triggers one silent session refresh.
 */
export class ApiClientError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors: FieldError[] = [],
  ) {
    super(message);
  }

  fieldError(field: string): string | undefined {
    return this.errors.find((e) => e.field === field)?.message;
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

let csrfPromise: Promise<void> | null = null;
async function ensureCsrf(): Promise<string> {
  let token = readCookie("ns_csrf");
  if (!token) {
    csrfPromise ??= fetch("/api/v1/auth/csrf", { credentials: "same-origin" }).then(() => undefined);
    await csrfPromise;
    csrfPromise = null;
    token = readCookie("ns_csrf");
  }
  return token ?? "";
}

let refreshPromise: Promise<boolean> | null = null;
async function refreshSession(): Promise<boolean> {
  refreshPromise ??= (async () => {
    const res = await fetch("/api/v1/auth/refresh", {
      method: "POST",
      credentials: "same-origin",
      headers: { "X-CSRF-Token": await ensureCsrf() },
    });
    return res.ok;
  })();
  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

type Options = { method?: string; body?: unknown; retry?: boolean; signal?: AbortSignal };

export async function api<T = unknown>(path: string, opts: Options = {}): Promise<T> {
  const method = (opts.method ?? "GET").toUpperCase();
  const headers: Record<string, string> = { Accept: "application/json" };
  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
  if (opts.body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  if (!["GET", "HEAD"].includes(method)) headers["X-CSRF-Token"] = await ensureCsrf();

  const res = await fetch(`/api/v1${path}`, {
    method,
    headers,
    credentials: "same-origin",
    body: opts.body === undefined ? undefined : isForm ? (opts.body as FormData) : JSON.stringify(opts.body),
    signal: opts.signal,
  });

  const isAuthRoute = path.startsWith("/auth/");
  if (res.status === 401 && opts.retry !== false && !isAuthRoute) {
    if (await refreshSession()) return api<T>(path, { ...opts, retry: false });
  }
  if (res.status === 204) return undefined as T;

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok) {
    const d = (data ?? {}) as { detail?: unknown; errors?: FieldError[] };
    const message = typeof d.detail === "string" ? d.detail : "Something went wrong. Please try again.";
    throw new ApiClientError(res.status, message, d.errors ?? []);
  }
  return data as T;
}
