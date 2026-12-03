import Link from "next/link";

import { formatCedis } from "@/lib/format";
import type { ProductCard as Product } from "@/lib/types";

export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  const onSale = product.compare_at_pesewas !== null && product.compare_at_pesewas > product.price_pesewas;
  return (
    <article className="group relative flex flex-col">
      <Link href={`/product/${product.slug}`} className="block" aria-label={`${product.name}, ${formatCedis(product.price_pesewas)}`}>
        <div className="relative aspect-[3/4] overflow-hidden bg-sand">
          {product.thumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element -- images are pre-optimised WebP served by the API
            <img
              src={product.thumbnail}
              alt={product.name}
              loading={priority ? "eager" : "lazy"}
              decoding="async"
              className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            />
          ) : (
            <div className="flex size-full items-center justify-center text-sm text-muted">No image</div>
          )}
          <div className="absolute left-2 top-2 flex flex-col gap-1">
            {!product.in_stock && <span className="bg-ink px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-ivory">Sold out</span>}
            {onSale && <span className="bg-terracotta px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-white">Sale</span>}
            {product.is_bestseller && <span className="bg-gold px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-ink">Bestseller</span>}
          </div>
        </div>
      </Link>
      <div className="mt-3 flex flex-1 flex-col gap-1">
        <p className="text-xs uppercase tracking-wider text-muted">{product.category.name}</p>
        <h3 className="font-sans text-sm font-medium leading-snug">
          <Link href={`/product/${product.slug}`} className="hover:text-terracotta">
            {product.name}
          </Link>
        </h3>
        <p className="text-sm">
          <span className="font-semibold">{formatCedis(product.price_pesewas)}</span>
          {onSale && <s className="ml-2 text-muted">{formatCedis(product.compare_at_pesewas!)}</s>}
        </p>
        {product.rating_count > 0 && (
          <p className="text-xs text-muted" aria-label={`Rated ${product.rating_average} out of 5`}>
            ★ {product.rating_average} ({product.rating_count})
          </p>
        )}
      </div>
    </article>
  );
}

export function ProductGrid({ products, priorityCount = 0 }: { products: Product[]; priorityCount?: number }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4">
      {products.map((p, i) => (
        <li key={p.id}>
          <ProductCard product={p} priority={i < priorityCount} />
        </li>
      ))}
    </ul>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="animate-pulse">
          <div className="aspect-[3/4] bg-stone/70" />
          <div className="mt-3 h-3 w-1/3 bg-stone/70" />
          <div className="mt-2 h-4 w-2/3 bg-stone/70" />
          <div className="mt-2 h-4 w-1/4 bg-stone/70" />
        </li>
      ))}
    </ul>
  );
}
