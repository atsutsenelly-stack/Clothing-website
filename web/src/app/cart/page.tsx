"use client";

import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import Link from "next/link";

import { MAX_QTY, useStore } from "@/context/store";
import { formatCedis } from "@/lib/format";

export default function CartPage() {
  const { cart, cartSubtotal, cartCount, setQuantity, removeFromCart, ready } = useStore();

  if (!ready) {
    return <div className="container-page min-h-[50vh] py-12" aria-busy="true" />;
  }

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

  return (
    <div className="container-page py-10">
      <h1 className="text-4xl font-semibold">Your bag <span className="text-2xl text-muted">({cartCount})</span></h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_360px]">
        <ul className="divide-y divide-stone border-y border-stone">
          {cart.map((line) => (
            <li key={line.variant_id} className="flex gap-4 py-5">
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
                  </div>
                  <p className="font-semibold">{formatCedis(line.price_pesewas * line.quantity)}</p>
                </div>
                <div className="mt-auto flex items-center justify-between pt-4">
                  <div className="flex items-center border border-stone bg-white">
                    <button type="button" className="p-2.5 disabled:opacity-40" aria-label={`Decrease quantity of ${line.name}`} onClick={() => setQuantity(line.variant_id, line.quantity - 1)} disabled={line.quantity <= 1}>
                      <Minus className="size-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm" aria-label="Quantity">{line.quantity}</span>
                    <button type="button" className="p-2.5 disabled:opacity-40" aria-label={`Increase quantity of ${line.name}`} onClick={() => setQuantity(line.variant_id, line.quantity + 1)} disabled={line.quantity >= MAX_QTY}>
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                  <button type="button" onClick={() => removeFromCart(line.variant_id)} className="flex items-center gap-1 text-sm text-muted hover:text-danger">
                    <Trash2 className="size-4" /> Remove
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <aside className="h-fit bg-white p-6 shadow-sm" aria-label="Order summary">
          <h2 className="text-2xl font-semibold">Order summary</h2>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatCedis(cartSubtotal)}</dd></div>
            <div className="flex justify-between text-muted"><dt>Delivery</dt><dd>Calculated at checkout</dd></div>
          </dl>
          <div className="mt-5 flex justify-between border-t border-stone pt-5 text-base font-semibold">
            <span>Estimated total</span><span>{formatCedis(cartSubtotal)}</span>
          </div>
          <Link href="/checkout" className="btn-primary mt-6 w-full">Proceed to checkout</Link>
          <p className="mt-3 text-center text-xs text-muted">Prices and stock are confirmed securely at checkout.</p>
          <Link href="/shop" className="mt-4 block text-center text-sm underline underline-offset-4">Continue shopping</Link>
        </aside>
      </div>
    </div>
  );
}
