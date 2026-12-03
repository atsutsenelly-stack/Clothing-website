"use client";

import Link from "next/link";

import { useStore } from "@/context/store";
import { formatCedis } from "@/lib/format";

export function RecentlyViewed({ excludeId }: { excludeId?: number }) {
  const { recent, ready } = useStore();
  const items = recent.filter((r) => r.id !== excludeId).slice(0, 6);
  if (!ready || items.length === 0) return null;
  return (
    <section className="container-page py-14" aria-labelledby="recent-heading">
      <h2 id="recent-heading" className="mb-6 text-3xl font-semibold">
        Recently viewed
      </h2>
      <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
        {items.map((p) => (
          <li key={p.id}>
            <Link href={`/product/${p.slug}`} className="group block">
              <div className="aspect-[3/4] overflow-hidden bg-sand">
                {p.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.image} alt={p.name} loading="lazy" className="size-full object-cover transition-transform group-hover:scale-105" />
                )}
              </div>
              <p className="mt-2 truncate text-xs">{p.name}</p>
              <p className="text-xs font-semibold">{formatCedis(p.price_pesewas)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
