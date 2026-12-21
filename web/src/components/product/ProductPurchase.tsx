"use client";

import { Check, Heart, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { MAX_QTY, useStore, type SavedProduct } from "@/context/store";
import { ApiClientError } from "@/lib/client";
import type { ProductDetail } from "@/lib/types";

export function ProductPurchase({ product }: { product: ProductDetail }) {
  const { addToCart, toggleWishlist, isWishlisted, addRecent } = useStore();
  // Jewellery, bags and the like come in "One size": nothing to choose, so it is pre-selected.
  const oneSize = product.variants.length === 1 && product.variants[0].size === "ONE";
  const [variantId, setVariantId] = useState<number | null>(oneSize ? product.variants[0].variant_id : null);
  const [qty, setQty] = useState(1);
  const [error, setError] = useState("");
  const [added, setAdded] = useState(false);

  const saved: SavedProduct = {
    id: product.id,
    slug: product.slug,
    name: product.name,
    price_pesewas: product.price_pesewas,
    image: product.thumbnail,
    category: product.category.name,
  };

  useEffect(() => {
    addRecent(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- record once per product
  }, [product.id]);

  const selected = product.variants.find((v) => v.variant_id === variantId) ?? null;
  const wished = isWishlisted(product.id);

  const [busy, setBusy] = useState(false);

  async function onAdd() {
    if (!selected) {
      setError("Please select a size.");
      return;
    }
    setBusy(true);
    try {
      await addToCart(
      {
        variant_id: selected.variant_id,
        product_slug: product.slug,
        name: product.name,
        size: selected.size_label,
        image: product.thumbnail,
        price_pesewas: product.price_pesewas,
      },
      qty,
      );
      setAdded(true);
      window.setTimeout(() => setAdded(false), 3500);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Could not add to your bag. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const toggleWish = () => {
    toggleWishlist(saved).catch(() => setError("Could not update your wishlist. Please try again."));
  };

  if (product.variants.length === 0 || !product.in_stock) {
    return (
      <div className="mt-8 space-y-3">
        <p className="font-semibold text-danger">Currently sold out</p>
        <WishButton wished={wished} onClick={toggleWish} wide />
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-6">
      {oneSize ? (
        <div>
          <p className="text-sm font-semibold">One size</p>
          {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
          {selected?.low_stock && <p className="mt-2 text-sm font-medium text-terracotta">Only a few left.</p>}
        </div>
      ) : (
      <fieldset>
        <div className="mb-3 flex items-center justify-between">
          <legend className="text-sm font-semibold">
            Size{selected ? `: ${selected.size_label}` : ""}
          </legend>
          <Link href="/faq#sizing" className="text-xs underline underline-offset-4 hover:text-terracotta">
            Size guide
          </Link>
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Choose a size" aria-describedby={error ? "size-error" : undefined}>
          {product.variants.map((v) => (
            <button
              key={v.variant_id}
              type="button"
              role="radio"
              aria-checked={variantId === v.variant_id}
              disabled={!v.available}
              onClick={() => {
                setVariantId(v.variant_id);
                setError("");
              }}
              className={`min-w-14 border px-4 py-3 text-sm transition-colors disabled:cursor-not-allowed disabled:text-muted disabled:line-through ${
                variantId === v.variant_id ? "border-ink bg-ink text-ivory" : "border-stone bg-white hover:border-ink"
              }`}
            >
              {v.size_label}
            </button>
          ))}
        </div>
        {error && (
          <p id="size-error" role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        )}
        {selected?.low_stock && <p className="mt-2 text-sm font-medium text-terracotta">Only a few left in this size.</p>}
      </fieldset>
      )}

      <div className="flex flex-wrap items-stretch gap-3">
        <div className="flex items-center border border-stone bg-white" aria-label="Quantity">
          <button type="button" className="p-3 disabled:opacity-40" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease quantity">
            <Minus className="size-4" />
          </button>
          <span className="w-8 text-center text-sm font-semibold" aria-live="polite">
            {qty}
          </span>
          <button type="button" className="p-3 disabled:opacity-40" onClick={() => setQty((q) => Math.min(MAX_QTY, q + 1))} disabled={qty >= MAX_QTY} aria-label="Increase quantity">
            <Plus className="size-4" />
          </button>
        </div>
        <button type="button" onClick={onAdd} className="btn-primary flex-1" disabled={busy}>
          {added ? (
            <>
              <Check className="size-4" /> Added to bag
            </>
          ) : (
            "Add to bag"
          )}
        </button>
        <WishButton wished={wished} onClick={toggleWish} />
      </div>
      <p role="status" className="min-h-5 text-sm text-forest">
        {added && (
          <>
            {product.name} added to your bag.{" "}
            <Link href="/cart" className="font-semibold underline underline-offset-4">
              View bag
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

function WishButton({ wished, onClick, wide = false }: { wished: boolean; onClick: () => void; wide?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={wished}
      aria-label={wished ? "Remove from wishlist" : "Add to wishlist"}
      className={`btn-outline px-4 ${wide ? "w-full" : ""}`}
    >
      <Heart className={`size-4 ${wished ? "fill-terracotta text-terracotta" : ""}`} />
      {wide && (wished ? "Saved to wishlist" : "Add to wishlist")}
    </button>
  );
}
