import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";

import { ProductGrid } from "@/components/product/ProductCard";
import { Stars } from "@/components/product/Reviews";
import { getProducts, getPromotions, getReviewHighlights } from "@/lib/api";
import type { ProductFilters } from "@/lib/types";

/** Fetch at request time (never at build time); hide the section if the API is unavailable. */
async function safe<T>(load: () => Promise<T>): Promise<T | null> {
  await connection();
  try {
    return await load();
  } catch (e) {
    console.error("[home] section data unavailable:", (e as Error).message);
    return null;
  }
}

export function SectionHeading({ eyebrow, title, href, linkLabel = "View all" }: {
  eyebrow?: string;
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-8 flex items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h2 className="text-3xl font-semibold sm:text-4xl">{title}</h2>
      </div>
      {href && (
        <Link href={href} className="group inline-flex shrink-0 items-center gap-1 text-sm font-semibold hover:text-terracotta">
          {linkLabel} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      )}
    </div>
  );
}

/** A titled row of products. Renders nothing if there are no products (or the API is unavailable). */
export async function ProductRow({ eyebrow, title, href, filters, limit = 4 }: {
  eyebrow?: string;
  title: string;
  href: string;
  filters: ProductFilters & { featured?: boolean; bestseller?: boolean };
  limit?: number;
}) {
  const page = await safe(() => getProducts({ ...filters, page_size: limit }));
  if (!page || page.items.length === 0) return null;
  return (
    <section className="container-page py-14" aria-label={title}>
      <SectionHeading eyebrow={eyebrow} title={title} href={href} />
      <ProductGrid products={page.items} />
    </section>
  );
}

export async function PromotionBanners() {
  const promos = await safe(() => getPromotions("home_banner"));
  if (!promos || promos.length === 0) return null;
  return (
    <section className="container-page grid gap-4 py-6 md:grid-cols-2" aria-label="Current offers">
      {promos.slice(0, 2).map((p) => (
        <Link
          key={p.id}
          href={p.link_url.startsWith("/") ? p.link_url : "/shop"}
          className="group relative flex min-h-56 items-end overflow-hidden bg-forest p-8 text-ivory"
        >
          {p.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.image_url} alt="" className="absolute inset-0 size-full object-cover opacity-40 transition-transform duration-700 group-hover:scale-105" />
          )}
          <div className="relative">
            <h3 className="text-3xl font-semibold">{p.title}</h3>
            {p.subtitle && <p className="mt-1 text-sm text-ivory/85">{p.subtitle}</p>}
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 group-hover:underline">
              {p.cta_label} <ArrowRight className="size-4" aria-hidden />
            </span>
          </div>
        </Link>
      ))}
    </section>
  );
}

/** Real customer reviews (approved, 4★+). Hidden entirely until there are some — no invented testimonials. */
export async function Testimonials() {
  const reviews = await safe(() => getReviewHighlights(3));
  if (!reviews?.length) return null;
  return (
    <section className="container-page py-16" aria-labelledby="testimonials-heading">
      <p className="eyebrow mb-2 text-center">Loved by our customers</p>
      <h2 id="testimonials-heading" className="text-center text-3xl font-semibold sm:text-4xl">What shoppers are saying</h2>
      <ul className="mt-10 grid gap-6 md:grid-cols-3">
        {reviews.map((r) => (
          <li key={r.id} className="flex flex-col bg-white p-6">
            <Stars value={r.rating} />
            <blockquote className="mt-4 flex-1 font-display text-xl leading-snug">&ldquo;{r.title || r.body}&rdquo;</blockquote>
            {r.title && r.body && <p className="mt-3 line-clamp-3 text-sm text-ink-soft">{r.body}</p>}
            <p className="mt-4 text-xs text-muted">
              {r.author}
              {r.product_slug && (
                <>
                  {" "}on <Link href={`/product/${r.product_slug}`} className="underline underline-offset-2">{r.product_name}</Link>
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RowSkeleton() {
  return (
    <div className="container-page py-14" aria-hidden>
      <div className="mb-8 h-9 w-56 animate-pulse bg-stone/70" />
      <div className="grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="aspect-[3/4] animate-pulse bg-stone/70" />
        ))}
      </div>
    </div>
  );
}
