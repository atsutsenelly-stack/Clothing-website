"use client";

import { SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";

import { sizeOptionsFor, SORT_OPTIONS } from "@/lib/site";
import type { Category } from "@/lib/types";

/** Build the next URL from the current query, replacing/removing keys and resetting the page. */
/** The department (women, men, kids) a category belongs to, or null when browsing everything. */
export function departmentOf(categories: Category[], slug?: string): string | null {
  if (!slug) return null;
  for (const dept of categories) {
    if (dept.slug === slug || dept.children.some((c) => c.slug === slug)) return dept.slug;
  }
  return null;
}

export function nextQuery(current: URLSearchParams, changes: Record<string, string | null>): string {
  const params = new URLSearchParams(current.toString());
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === "") params.delete(k);
    else params.set(k, v);
  }
  if (!("page" in changes)) params.delete("page");
  const s = params.toString();
  return s ? `?${s}` : "";
}

function useFilterNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const apply = (changes: Record<string, string | null>) =>
    startTransition(() => router.push(`${pathname}${nextQuery(searchParams, changes)}`, { scroll: false }));
  return { apply, pending, searchParams };
}

export function SortSelect() {
  const { apply, searchParams } = useFilterNavigation();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="hidden text-muted sm:inline">Sort by</span>
      <select
        className="rounded-sm border border-stone bg-white px-3 py-2 text-sm"
        value={searchParams.get("sort") ?? "newest"}
        onChange={(e) => apply({ sort: e.target.value === "newest" ? null : e.target.value })}
        aria-label="Sort products"
      >
        {SORT_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function FilterPanel({ categories, activeSlug }: { categories: Category[]; activeSlug?: string }) {
  const { apply, pending, searchParams } = useFilterNavigation();
  const [min, setMin] = useState(searchParams.get("min_price") ?? "");
  const [max, setMax] = useState(searchParams.get("max_price") ?? "");
  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const size = searchParams.get("size");
  const qs = searchParams.toString();

  const priceError = min !== "" && max !== "" && Number(min) > Number(max) ? "Minimum is higher than maximum." : "";
  const sizeOptions = sizeOptionsFor(departmentOf(categories, activeSlug));
  // Leave out sections with no products yet (e.g. a new department), unless the shopper is in one.
  const shown = (cats: Category[]) =>
    cats.filter((c) => c.product_count !== 0 || c.slug === activeSlug || c.children.some((ch) => ch.slug === activeSlug));

  return (
    <div className={`space-y-8 ${pending ? "opacity-60" : ""}`} aria-busy={pending}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          apply({ q: q.trim() || null });
        }}
      >
        <label htmlFor="filter-q" className="label">
          Search
        </label>
        <input id="filter-q" type="search" maxLength={80} value={q} onChange={(e) => setQ(e.target.value)} className="field" placeholder="e.g. Ankara" />
      </form>

      <div>
        <p className="label">Category</p>
        <ul className="space-y-1 text-sm">
          <li>
            <Link href={`/shop${qs ? `?${qs}` : ""}`} className={!activeSlug ? "font-semibold text-terracotta" : "hover:text-terracotta"}>
              All products
            </Link>
          </li>
          {shown(categories).map((dept) => (
            <li key={dept.slug}>
              <Link
                href={`/shop/${dept.slug}${qs ? `?${qs}` : ""}`}
                className={activeSlug === dept.slug ? "font-semibold text-terracotta" : "hover:text-terracotta"}
              >
                {dept.name}
              </Link>
              <ul className="ml-3 mt-1 space-y-1 border-l border-stone pl-3">
                {shown(dept.children).map((c) => (
                  <li key={c.slug}>
                    <Link
                      href={`/shop/${c.slug}${qs ? `?${qs}` : ""}`}
                      className={activeSlug === c.slug ? "font-semibold text-terracotta" : "text-ink-soft hover:text-terracotta"}
                    >
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!priceError) apply({ min_price: min || null, max_price: max || null });
        }}
      >
        <fieldset>
          <legend className="label">Price (GH₵)</legend>
          <div className="flex items-center gap-2">
            <input type="number" min={0} inputMode="numeric" aria-label="Minimum price" placeholder="Min" value={min} onChange={(e) => setMin(e.target.value)} className="field" aria-invalid={!!priceError} />
            <span className="text-muted">–</span>
            <input type="number" min={0} inputMode="numeric" aria-label="Maximum price" placeholder="Max" value={max} onChange={(e) => setMax(e.target.value)} className="field" aria-invalid={!!priceError} />
          </div>
          {priceError && <p className="mt-1 text-xs text-danger">{priceError}</p>}
          <button type="submit" className="btn-outline mt-3 w-full py-2" disabled={!!priceError}>
            Apply price
          </button>
        </fieldset>
      </form>

      {sizeOptions.length > 0 && (
      <fieldset>
        <legend className="label">Size</legend>
        <div className="flex flex-wrap gap-2">
          {sizeOptions.map((s) => (
            <button
              key={s.code}
              type="button"
              aria-pressed={size === s.code}
              onClick={() => apply({ size: size === s.code ? null : s.code })}
              className={`min-w-11 border px-3 py-2 text-sm ${size === s.code ? "border-ink bg-ink text-ivory" : "border-stone bg-white hover:border-ink"}`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </fieldset>
      )}

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-terracotta"
          checked={searchParams.get("in_stock") === "true"}
          onChange={(e) => apply({ in_stock: e.target.checked ? "true" : null })}
        />
        In stock only
      </label>

      {qs && (
        <Link href="?" className="inline-block text-sm font-semibold underline underline-offset-4 hover:text-terracotta">
          Clear all filters
        </Link>
      )}
    </div>
  );
}

export function ShopFilters({ categories, activeSlug }: { categories: Category[]; activeSlug?: string }) {
  const [open, setOpen] = useState(false);
  const qs = useSearchParams().toString();
  const [lastQs, setLastQs] = useState(qs);
  if (qs !== lastQs) {
    // A filter was applied: close the mobile drawer.
    setLastQs(qs);
    setOpen(false);
  }

  return (
    <>
      <aside className="hidden w-60 shrink-0 lg:block" aria-label="Filters">
        <FilterPanel key={qs} categories={categories} activeSlug={activeSlug} />
      </aside>
      <button type="button" className="btn-outline py-2 lg:hidden" onClick={() => setOpen(true)} aria-expanded={open}>
        <SlidersHorizontal className="size-4" /> Filters
      </button>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <button type="button" className="absolute inset-0 bg-ink/40" aria-label="Close filters" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 right-0 w-80 max-w-[88%] animate-slide-in-right overflow-y-auto bg-ivory p-5 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <p className="font-display text-2xl font-semibold">Filters</p>
              <button type="button" onClick={() => setOpen(false)} className="p-2" aria-label="Close filters">
                <X className="size-5" />
              </button>
            </div>
            <FilterPanel key={qs} categories={categories} activeSlug={activeSlug} />
          </div>
        </div>
      )}
    </>
  );
}
