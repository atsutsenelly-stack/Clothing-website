"use client";

import { AlertCircle, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { CouponField, SummaryRows } from "@/components/cart/OrderSummary";
import { MAX_QTY, useStore } from "@/context/store";
import { ApiClientError } from "@/lib/client";
import { formatCedis } from "@/lib/format";
import type { Quote } from "@/lib/types";

export default function CartPage() {
  const { cart, cartCount, setQuantity, removeFromCart, getQuote, ready, cartError } = useStore();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [coupon, setCoupon] = useState("");
  const [error, setError] = useState("");
  const [busyLine, setBusyLine] = useState<number | null>(null);

  // Re-price on the server whenever the bag or coupon changes.
  const signature = useMemo(() => cart.map((l) => `${l.variant_id}:${l.quantity}`).join(","), [cart]);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    getQuote(coupon || undefined)
      .then((q) => active && setQuote(q))
      .catch(() => active && setError("We couldn't check the latest prices. Please refresh the page."));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- getQuote changes with the cart; signature captures that
  }, [ready, signature, coupon]);

  async function change(fn: () => Promise<void>, variantId: number) {
    setBusyLine(variantId);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Could not update your bag.");
    } finally {
      setBusyLine(null);
    }
  }

  if (!ready) return <div className="container-page min-h-[50vh] py-12" aria-busy="true" />;

  if (cart.length === 0) {
    return (
      <div className="container-page flex min-h-[55vh] flex-col items-center justify-center py-16 text-center">
        <ShoppingBag className="size-12 text-muted" aria-hidden />
        <h1 className="mt-6 text-4xl font-semibold">Your bag is empty</h1>
        <p className="mt-2 text-ink-soft">Find something you love and it will appear here.</p>
        <Link href="/shop" className="btn-primary mt-8">Start shopping</Link>
      </div>
    );
  }

  const problems = new Map(quote?.lines.map((l) => [l.variant_id, l.problem]) ?? []);
  const lineTotals = new Map(quote?.lines.map((l) => [l.variant_id, l.line_total_pesewas]) ?? []);

  return (
    <div className="container-page py-10">
      <h1 className="text-4xl font-semibold">
        Your bag <span className="text-2xl text-muted">({cartCount})</span>
      </h1>
      {(error || cartError) && <p role="alert" className="mt-4 text-sm text-danger">{error || cartError}</p>}
      {quote?.problems.map((p) => (
        <p key={p} role="alert" className="mt-4 flex items-center gap-2 text-sm text-danger"><AlertCircle className="size-4" />{p}</p>
      ))}
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_360px]">
        <ul className="divide-y divide-stone border-y border-stone">
          {cart.map((line) => {
            const problem = problems.get(line.variant_id);
            return (
              <li key={line.variant_id} className={`flex gap-4 py-5 ${busyLine === line.variant_id ? "opacity-60" : ""}`}>
                <Link href={`/product/${line.product_slug}`} className="w-24 shrink-0 bg-sand sm:w-28">
                  {line.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={line.image} alt={line.name} className="aspect-[3/4] w-full object-cover" />
                  )}
                </Link>
                <div className="flex flex-1 flex-col">
                  <div className="flex justify-between gap-4">
                    <div>
                      <Link href={`/product/${line.product_slug}`} className="font-medium hover:text-terracotta">{line.name}</Link>
                      <p className="mt-1 text-sm text-muted">Size: {line.size}</p>
                      <p className="mt-1 text-sm">{formatCedis(line.price_pesewas)}</p>
                      {problem && <p className="mt-1 flex items-center gap-1 text-sm font-medium text-danger"><AlertCircle className="size-4" />{problem}</p>}
                    </div>
                    <p className="font-semibold">{formatCedis(lineTotals.get(line.variant_id) ?? line.price_pesewas * line.quantity)}</p>
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-4">
                    <div className="flex items-center border border-stone bg-white">
                      <button type="button" className="p-2.5 disabled:opacity-40" aria-label={`Decrease quantity of ${line.name}`}
                        onClick={() => change(() => setQuantity(line.variant_id, line.quantity - 1), line.variant_id)}
                        disabled={line.quantity <= 1 || busyLine !== null}>
                        <Minus className="size-3.5" />
                      </button>
                      <span className="w-8 text-center text-sm" aria-label="Quantity">{line.quantity}</span>
                      <button type="button" className="p-2.5 disabled:opacity-40" aria-label={`Increase quantity of ${line.name}`}
                        onClick={() => change(() => setQuantity(line.variant_id, line.quantity + 1), line.variant_id)}
                        disabled={line.quantity >= MAX_QTY || busyLine !== null}>
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <button type="button" onClick={() => change(() => removeFromCart(line.variant_id), line.variant_id)}
                      className="flex items-center gap-1 text-sm text-muted hover:text-danger" disabled={busyLine !== null}>
                      <Trash2 className="size-4" /> Remove
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <aside className="h-fit bg-white p-6 shadow-sm" aria-label="Order summary">
          <h2 className="mb-5 text-2xl font-semibold">Order summary</h2>
          {quote ? <SummaryRows quote={quote} /> : <div className="h-28 animate-pulse bg-stone/40" />}
          <CouponField value={coupon} onApply={setCoupon} error={quote?.coupon_error ?? null} applied={quote?.coupon_code ?? null} />
          <Link
            href={`/checkout${quote?.coupon_code ? `?coupon=${encodeURIComponent(quote.coupon_code)}` : ""}`}
            className={`btn-primary mt-4 w-full ${quote && !quote.ok ? "pointer-events-none opacity-50" : ""}`}
            aria-disabled={!!quote && !quote.ok}
          >
            Proceed to checkout
          </Link>
          {quote && !quote.ok && <p className="mt-2 text-center text-xs text-danger">Please fix the highlighted items first.</p>}
          <p className="mt-3 text-center text-xs text-muted">Secure payment with Mobile Money or card via Paystack.</p>
          <Link href="/shop" className="mt-4 block text-center text-sm underline underline-offset-4">Continue shopping</Link>
        </aside>
      </div>
    </div>
  );
}
