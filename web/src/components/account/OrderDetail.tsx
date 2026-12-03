"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { formatDate, StatusBadge } from "@/components/account/OrderList";
import { FormAlert } from "@/components/auth/forms";
import { startPaystack } from "@/components/checkout/CheckoutForm";
import { useAuth } from "@/context/auth";
import { api, ApiClientError } from "@/lib/client";
import { formatCedis } from "@/lib/format";
import { ORDER_STATUS_LABELS, type Order } from "@/lib/types";

export function OrderDetail({ number }: { number: string }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(`/account/orders/${number}`)}`);
  }, [loading, user, router, number]);

  useEffect(() => {
    if (!user) return;
    api<Order>(`/orders/${encodeURIComponent(number)}`)
      .then(setOrder)
      .catch((e) => setError(e instanceof ApiClientError && e.status === 404 ? "Order not found." : "We couldn't load this order."));
  }, [user, number]);

  async function pay() {
    setBusy(true);
    setError("");
    try {
      await startPaystack(`/orders/${encodeURIComponent(number)}/pay`);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "We couldn't start the payment. Please try again.");
      setBusy(false);
    }
  }

  async function cancel() {
    if (!window.confirm("Cancel this order?")) return;
    setBusy(true);
    setError("");
    try {
      setOrder(await api<Order>(`/orders/${encodeURIComponent(number)}/cancel`, { method: "POST" }));
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "We couldn't cancel this order.");
    } finally {
      setBusy(false);
    }
  }

  if (!order) {
    return (
      <div className="container-page min-h-[50vh] py-10">
        {error ? <FormAlert message={error} /> : <div className="h-64 animate-pulse bg-stone/40" aria-busy="true" />}
        <Link href="/account?tab=orders" className="mt-6 inline-flex items-center gap-1 text-sm underline"><ArrowLeft className="size-4" /> All orders</Link>
      </div>
    );
  }

  return (
    <div className="container-page py-10">
      <Link href="/account?tab=orders" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" /> All orders</Link>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-4xl font-semibold">Order {order.number}</h1>
        <StatusBadge status={order.status} />
      </div>
      <p className="mt-1 text-sm text-muted">Placed {formatDate(order.created_at, true)}</p>
      <div className="mt-4"><FormAlert message={error} /></div>

      {order.status === "pending_payment" && (
        <div className="mt-6 flex flex-wrap items-center gap-3 border border-gold bg-gold/10 p-4 text-sm">
          <span className="flex-1">This order is waiting for payment. Items are not reserved until it is paid.</span>
          <button type="button" className="btn-primary py-2" onClick={pay} disabled={busy}>Pay {formatCedis(order.total_pesewas)}</button>
          <button type="button" className="btn-outline py-2" onClick={cancel} disabled={busy}>Cancel order</button>
        </div>
      )}
      {order.tracking_number && <p className="mt-6 text-sm">Tracking number: <strong>{order.tracking_number}</strong></p>}

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_340px]">
        <div>
          <ul className="divide-y divide-stone border-y border-stone">
            {order.items.map((it) => (
              <li key={`${it.product_sku}-${it.size_label}`} className="flex gap-4 py-4">
                <div className="w-20 shrink-0 bg-sand">
                  {it.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={it.image_url} alt={it.product_name} className="aspect-[3/4] w-full object-cover" />
                  )}
                </div>
                <div className="flex-1 text-sm">
                  <p className="font-medium">{it.product_name}</p>
                  <p className="text-muted">Size {it.size_label}{it.colour_name ? ` · ${it.colour_name}` : ""} · Qty {it.quantity}</p>
                  <p className="text-muted">{formatCedis(it.unit_price_pesewas)} each</p>
                </div>
                <p className="font-semibold">{formatCedis(it.line_total_pesewas)}</p>
              </li>
            ))}
          </ul>

          <h2 className="mt-10 text-2xl font-semibold">Order progress</h2>
          <ol className="mt-4 space-y-4 border-l-2 border-stone pl-6">
            {order.history.map((h, i) => (
              <li key={i} className="relative">
                <span className="absolute -left-[31px] top-1 size-3 rounded-full bg-terracotta" aria-hidden />
                <p className="font-semibold">{ORDER_STATUS_LABELS[h.status] ?? h.status}</p>
                <p className="text-xs text-muted">{formatDate(h.created_at, true)}</p>
                {h.note && <p className="mt-1 text-sm text-ink-soft">{h.note}</p>}
              </li>
            ))}
          </ol>
        </div>

        <aside className="h-fit space-y-6 bg-white p-6 shadow-sm">
          <div>
            <h2 className="mb-4 text-xl font-semibold">Summary</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatCedis(order.subtotal_pesewas)}</dd></div>
              {order.discount_pesewas > 0 && <div className="flex justify-between text-forest"><dt>Discount</dt><dd>−{formatCedis(order.discount_pesewas)}</dd></div>}
              <div className="flex justify-between"><dt>Delivery</dt><dd>{order.delivery_fee_pesewas ? formatCedis(order.delivery_fee_pesewas) : "Free"}</dd></div>
              <div className="flex justify-between border-t border-stone pt-3 text-base font-semibold"><dt>Total</dt><dd>{formatCedis(order.total_pesewas)}</dd></div>
            </dl>
          </div>
          <div className="text-sm">
            <h2 className="mb-2 text-xl font-semibold">Delivery to</h2>
            <p className="font-medium">{order.ship_full_name}</p>
            <p>{order.ship_phone}</p>
            <p>{order.ship_line1}</p>
            {order.ship_line2 && <p>{order.ship_line2}</p>}
            <p>{order.ship_city}, {order.ship_region}</p>
            {order.ship_digital_address && <p>{order.ship_digital_address}</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}
