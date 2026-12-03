import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ProductGrid, ProductGridSkeleton } from "@/components/product/ProductCard";
import { ShopFilters, SortSelect } from "@/components/shop/ShopFilters";
import { findCategory, getCategories, getProducts } from "@/lib/api";
import { cleanParams } from "@/lib/format";
import { FILTER_KEYS } from "@/lib/site";
import type { ProductFilters } from "@/lib/types";

type Props = {
  categorySlug?: string;
  searchParams: Record<string, string | string[] | undefined>;
};

/** Shop listing: heading, filters, sort, product grid and pagination. */
export async function ShopView({ categorySlug, searchParams }: Props) {
  const categories = await getCategories();
  const found = categorySlug ? findCategory(categories, categorySlug) : null;
  if (categorySlug && !found) notFound();

  const filters = cleanParams(searchParams, FILTER_KEYS) as ProductFilters;
  const possessive = (name: string) => (name.endsWith("s") ? `${name}'` : `${name}'s`);
  const title = found
    ? found.parent
      ? found.category.name
      : `${possessive(found.category.name)} Fashion`
    : filters.q
      ? `Results for “${filters.q}”`
      : "Shop all";

  return (
    <div className="container-page py-10">
      <nav aria-label="Breadcrumb" className="mb-4 text-xs text-muted">
        <ol className="flex flex-wrap gap-1.5">
          <li>
            <Link href="/" className="hover:text-ink">Home</Link> /
          </li>
          <li>
            <Link href="/shop" className="hover:text-ink">Shop</Link>
            {found && " /"}
          </li>
          {found?.parent && (
            <li>
              <Link href={`/shop/${found.parent.slug}`} className="hover:text-ink">{found.parent.name}</Link> /
            </li>
          )}
          {found && <li aria-current="page" className="text-ink">{found.category.name}</li>}
        </ol>
      </nav>
      {found?.parent && <p className="eyebrow mb-2">{possessive(found.parent.name)} fashion</p>}
      <h1 className="text-4xl font-semibold sm:text-5xl">{title}</h1>

      {found && found.category.children.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-2">
          {found.category.children.map((c) => (
            <li key={c.slug}>
              <Link href={`/shop/${c.slug}`} className="inline-block border border-stone bg-white px-4 py-2 text-sm hover:border-ink">
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-8 flex gap-10">
        <ShopFilters categories={categories} activeSlug={categorySlug} />
        <div className="min-w-0 flex-1">
          <Suspense key={JSON.stringify(filters)} fallback={<ResultsSkeleton />}>
            <Results categorySlug={categorySlug} filters={filters} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

async function Results({ categorySlug, filters }: { categorySlug?: string; filters: ProductFilters }) {
  const page = await getProducts({ ...filters, category: categorySlug, page_size: 12 });
  const current = page.page;

  const pageHref = (n: number) => {
    const p = new URLSearchParams(filters as Record<string, string>);
    if (n === 1) p.delete("page");
    else p.set("page", String(n));
    const s = p.toString();
    return s ? `?${s}` : "?";
  };

  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-4 lg:justify-between">
        <p className="text-sm text-muted" role="status">
          {page.total} {page.total === 1 ? "product" : "products"}
        </p>
        <SortSelect />
      </div>
      {page.items.length === 0 ? (
        <div className="border border-dashed border-stone px-6 py-16 text-center">
          <p className="font-display text-2xl">No products match your filters.</p>
          <p className="mt-2 text-sm text-ink-soft">Try removing a filter or searching for something else.</p>
          <Link href="?" className="btn-primary mt-6">Clear filters</Link>
        </div>
      ) : (
        <ProductGrid products={page.items} priorityCount={4} />
      )}
      {page.pages > 1 && (
        <nav aria-label="Pagination" className="mt-12 flex items-center justify-center gap-1">
          {current > 1 && (
            <Link href={pageHref(current - 1)} className="px-3 py-2 text-sm hover:text-terracotta" rel="prev">
              ← Previous
            </Link>
          )}
          {Array.from({ length: page.pages }, (_, i) => i + 1).map((n) => (
            <Link
              key={n}
              href={pageHref(n)}
              aria-current={n === current ? "page" : undefined}
              className={`flex size-10 items-center justify-center text-sm ${n === current ? "bg-ink text-ivory" : "hover:bg-stone"}`}
            >
              {n}
            </Link>
          ))}
          {current < page.pages && (
            <Link href={pageHref(current + 1)} className="px-3 py-2 text-sm hover:text-terracotta" rel="next">
              Next →
            </Link>
          )}
        </nav>
      )}
    </>
  );
}

function ResultsSkeleton() {
  return (
    <>
      <div className="mb-6 h-9 w-full animate-pulse bg-stone/50" />
      <ProductGridSkeleton count={12} />
    </>
  );
}

export function ShopSkeleton() {
  return (
    <div className="container-page py-10" aria-busy="true">
      <div className="mb-4 h-3 w-40 animate-pulse bg-stone/70" />
      <div className="h-12 w-72 animate-pulse bg-stone/70" />
      <div className="mt-8 flex gap-10">
        <div className="hidden w-60 shrink-0 space-y-4 lg:block">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-8 animate-pulse bg-stone/50" />)}
        </div>
        <div className="flex-1"><ResultsSkeleton /></div>
      </div>
    </div>
  );
}
