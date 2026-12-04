import "server-only";

import type { Category, ProductDetail, ProductFilters, ProductPage, ProductCard, Promotion, Review } from "./types";

/** Server-side base URL of the FastAPI backend (never exposed to the browser). */
const RAW_API_URL = (process.env.API_URL || "http://localhost:8000").trim().replace(/\/$/, "");
const API_URL = /^https?:\/\//.test(RAW_API_URL) ? RAW_API_URL : `https://${RAW_API_URL}`;

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}/api/v1${path}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new ApiError(res.status, `API ${res.status} for ${path}`);
  return (await res.json()) as T;
}

function query(params: Record<string, string | number | boolean | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") qs.set(k, String(v));
  const s = qs.toString();
  return s ? `?${s}` : "";
}

export const getCategories = () => get<Category[]>("/categories");

export const getProducts = (filters: ProductFilters & { page_size?: number; featured?: boolean; bestseller?: boolean }) =>
  get<ProductPage>(`/products${query(filters)}`);

export async function getProduct(slug: string): Promise<ProductDetail | null> {
  try {
    return await get<ProductDetail>(`/products/${encodeURIComponent(slug)}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export const getRelated = (slug: string, limit = 4) =>
  get<ProductCard[]>(`/products/${encodeURIComponent(slug)}/related?limit=${limit}`);

export const getPromotions = (placement?: string) => get<Promotion[]>(`/promotions${query({ placement })}`);

export const getReviewHighlights = (limit = 6) => get<Review[]>(`/reviews/highlights?limit=${limit}`);

/** Find a category (department or sub-category) by slug in the category tree. */
export function findCategory(tree: Category[], slug: string): { category: Category; parent: Category | null } | null {
  for (const top of tree) {
    if (top.slug === slug) return { category: top, parent: null };
    const child = top.children.find((c) => c.slug === slug);
    if (child) return { category: child, parent: top };
  }
  return null;
}
