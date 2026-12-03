import type { MetadataRoute } from "next";

import { getCategories, getProducts } from "@/lib/api";
import { site } from "@/lib/site";
import type { Category } from "@/lib/types";

const PAGES = ["", "/shop", "/about", "/contact", "/faq", "/shipping", "/returns", "/privacy", "/terms"];

function flatten(tree: Category[]): string[] {
  return tree.flatMap((c) => [c.slug, ...flatten(c.children)]);
}

/**
 * Built per request from the live catalogue (no build-time dependency on the API).
 * If the API is unreachable, the static pages are still listed.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = site.url.replace(/\/$/, "");
  const entries: MetadataRoute.Sitemap = PAGES.map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly", priority: p ? 0.5 : 1 }));
  try {
    const categories = flatten(await getCategories());
    entries.push(...categories.map((slug) => ({ url: `${base}/shop/${slug}`, changeFrequency: "daily" as const, priority: 0.8 })));
    let page = 1;
    let pages = 1;
    do {
      const result = await getProducts({ page: String(page), page_size: 48 });
      entries.push(...result.items.map((p) => ({ url: `${base}/product/${p.slug}`, changeFrequency: "weekly" as const, priority: 0.7 })));
      pages = result.pages;
      page += 1;
    } while (page <= pages && page <= 50);
  } catch {
    // Catalogue unavailable: serve the static pages rather than an error.
  }
  return entries;
}
