"use client";

import { Heart, X } from "lucide-react";
import Link from "next/link";

import { useStore } from "@/context/store";
import { formatCedis } from "@/lib/format";

export default function WishlistPage() {
  const { wishlist, toggleWishlist, ready } = useStore();

  if (!ready) return <div className="container-page min-h-[50vh] py-12" aria-busy="true" />;

  return (
    <div className="container-page py-10">
      <h1 className="text-4xl font-semibold">My wishlist</h1>
      {wishlist.length === 0 ? (
        <div className="flex min-h-[45vh] flex-col items-center justify-center text-center">
          <Heart className="size-12 text-muted" aria-hidden />
          <p className="mt-6 font-display text-3xl">Your wishlist is empty</p>
          <p className="mt-2 text-ink-soft">Tap the heart on any product to save it for later.</p>
          <Link href="/shop" className="btn-primary mt-8">Discover products</Link>
        </div>
      ) : (
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4">
          {wishlist.map((p) => (
            <li key={p.id} className="relative">
              <Link href={`/product/${p.slug}`} className="group block">
                <div className="aspect-[3/4] overflow-hidden bg-sand">
                  {p.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image} alt={p.name} className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                  )}
                </div>
                <p className="mt-3 text-xs uppercase tracking-wider text-muted">{p.category}</p>
                <p className="text-sm font-medium">{p.name}</p>
                <p className="text-sm font-semibold">{formatCedis(p.price_pesewas)}</p>
              </Link>
              <button
                type="button"
                onClick={() => void toggleWishlist(p)}
                className="absolute right-2 top-2 rounded-full bg-white/90 p-2 shadow-sm hover:text-danger"
                aria-label={`Remove ${p.name} from wishlist`}
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
