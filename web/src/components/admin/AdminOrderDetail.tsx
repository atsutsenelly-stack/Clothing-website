"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { dateTime, errorMessage, Notice, Pill, useApi } from "@/components/admin/ui";
import { api } from "@/lib/client";
import { formatCedis } from "@/lib/format";
import { ORDER_STATUS_LABELS, type Order, type OrderStatus } from "@/lib/types";

type Payment = { id: number; reference: string; amount_pesewas: number; status: string; channel: string | null; gateway_response: string | null; paid_at: string | null; created_at: string };
type AdminOrder = Order & {
  customer_id: number;
  customer_name: string;
  coupon_code: string | null;
  stock_committed: boolean;
  allowed_transitions: OrderStatus[];
  payments: Payment[];
};

const ACTION_LABELS: Partial<Record<OrderStatus, string>> = {
  processing: "Start processing",
  shipped: "Mark as shipped",
  delivered: "Mark as delivered",
  cancelled: "Cancel order",
  refunded: "Mark as refunded",
};

export function AdminOrderDetail({ number }: { number: string }) {
  const { data: order, setData, error } = useApi<AdminOrder>(`/admin/orders/${encodeURIComponent(number)}`);
  const [next, setNext] = useState<OrderStatus | "">("");
  const [note, setNote] = useState("");
  const [tracking, setTracking] = useState("");
  const [notify, setNotify] = useState(true);
  const [message, setMessage] = useState<{ text: string; tone: "error" | "success" } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!next) return;
    if ((next === "cancelled" || next === "refunded") && !window.confirm(
      `${ACTION_LABELS[next]}? Stock will be returned to the shop.${order?.payment_status === "paid" ? " Remember to refund the customer from your Paystack dashboard." : ""}`,
    )) return;
    setBusy(true);
    setMessage(null);
    try {
      const updated = await api<AdminOrder>(`/admin/orders/${encodeURIComponent(number)}/status`, {
        method: "POST",
        body: { status: next, note: note || null, tracking_number: next === "shipped" ? tracking || null : null, notify_customer: notify },
      });
      setData(updated);
      setNext("");
      setNote("");
      setMessage({ text: `Order updated${notify ? " and the customer has been emailed" : ""}.`, tone: "success" });
    } catch (err) {
      setMessage({ text: errorMessage(err), tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  if (!order) {
    return error ? <Notice message={error} /> : <div className="h-64 animate-pulse bg-white" aria-busy="true" />;
  }

  return (
    <div>
      <Link href="/admin/orders" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" /> Orders</Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold">{order.number}</h1>
        <Pill value={order.status} label={ORDER_STATUS_LABELS[order.status]} />
        <Pill value={order.payment_status} label={`Payment: ${order.payment_status}`} />
      </div>
      <p className="mt-1 text-sm text-muted">Placed {dateTime(order.created_at)}</p>
      {order.notes && (
        <p className="mt-4 border border-gold bg-gold/10 px-4 py-2.5 text-sm"><strong>Internal note:</strong> {order.notes}</p>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="bg-white p-5">
            <h2 className="mb-3 font-sans text-base font-semibold">Items</h2>
            <ul className="divide-y divide-stone">
              {order.items.map((it) => (
                <li key={`${it.product_sku}-${it.size_label}`} className="flex items-center gap-4 py-3 text-sm">
                  <div className="w-12 shrink-0 bg-sand">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {it.image_url && <img src={it.image_url} alt="" className="aspect-[3/4] w-full object-cover" />}
                  </div>
                  <div className="flex-1">
                    <p className="font-medium">{it.product_name}</p>
                    <p className="text-muted">{it.product_sku} · Size {it.size_label}{it.colour_name ? ` · ${it.colour_name}` : ""}</p>
                  </div>
                  <p className="tabular-nums text-muted">{it.quantity} × {formatCedis(it.unit_price_pesewas)}</p>
                  <p className="w-24 text-right font-semibold tabular-nums">{formatCedis(it.line_total_pesewas)}</p>
                </li>
              ))}
            </ul>
            <dl className="mt-4 ml-auto max-w-xs space-y-1 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{formatCedis(order.subtotal_pesewas)}</dd></div>
              {order.discount_pesewas > 0 && <div className="flex justify-between"><dt>Discount {order.coupon_code && `(${order.coupon_code})`}</dt><dd className="tabular-nums">−{formatCedis(order.discount_pesewas)}</dd></div>}
              <div className="flex justify-between"><dt>Delivery</dt><dd className="tabular-nums">{formatCedis(order.delivery_fee_pesewas)}</dd></div>
              <div className="flex justify-between border-t border-stone pt-2 font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatCedis(order.total_pesewas)}</dd></div>
            </dl>
          </section>

          <section className="bg-white p-5">
            <h2 className="mb-3 font-sans text-base font-semibold">Payments</h2>
            {order.payments.length === 0 ? <p className="text-sm text-muted">No payment attempts.</p> : (
              <ul className="space-y-2 text-sm">
                {order.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3">
                    <Pill value={p.status} />
                    <code className="text-xs">{p.reference}</code>
                    <span className="tabular-nums">{formatCedis(p.amount_pesewas)}</span>
                    {p.channel && <span className="text-muted">{p.channel.replace(/_/g, " ")}</span>}
                    <span className="text-muted">{dateTime(p.paid_at ?? p.created_at)}</span>
                    {p.gateway_response && <span className="text-xs text-muted">“{p.gateway_response}”</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="bg-white p-5">
            <h2 className="mb-3 font-sans text-base font-semibold">History</h2>
            <ol className="space-y-3 border-l-2 border-stone pl-5 text-sm">
              {order.history.map((h, i) => (
                <li key={i}>
                  <p className="font-medium">{ORDER_STATUS_LABELS[h.status] ?? h.status} <span className="font-normal text-muted">· {dateTime(h.created_at)}</span></p>
                  {h.note && <p className="text-ink-soft">{h.note}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="bg-white p-5">
            <h2 className="mb-3 font-sans text-base font-semibold">Update order</h2>
            {message && <Notice message={message.text} tone={message.tone} />}
            {order.allowed_transitions.length === 0 ? (
              <p className="text-sm text-muted">
                {order.status === "pending_payment" ? "Waiting for the customer to pay." : "This order is closed."}
              </p>
            ) : (
              <form onSubmit={submit} className="space-y-3">
                <fieldset className="space-y-1.5">
                  <legend className="label">Next step</legend>
                  {order.allowed_transitions.map((s) => (
                    <label key={s} className="flex items-center gap-2 text-sm">
                      <input type="radio" name="next" className="accent-terracotta" checked={next === s} onChange={() => setNext(s)} />
                      {ACTION_LABELS[s] ?? s}
                    </label>
                  ))}
                </fieldset>
                {next === "shipped" && (
                  <div>
                    <label htmlFor="tracking" className="label">Tracking number (optional)</label>
                    <input id="tracking" className="field" maxLength={80} value={tracking} onChange={(e) => setTracking(e.target.value)} />
                  </div>
                )}
                <div>
                  <label htmlFor="note" className="label">Note (shown to the customer)</label>
                  <textarea id="note" className="field min-h-20" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="accent-terracotta" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
                  Email the customer
                </label>
                <button type="submit" className="btn-primary w-full" disabled={!next || busy}>{busy ? "Saving…" : "Update order"}</button>
              </form>
            )}
          </section>

          <section className="bg-white p-5 text-sm">
            <h2 className="mb-2 font-sans text-base font-semibold">Customer</h2>
            <p className="font-medium">{order.customer_name}</p>
            <p><a href={`mailto:${order.email}`} className="underline underline-offset-2">{order.email}</a></p>
            <h3 className="mb-1 mt-4 font-semibold">Deliver to</h3>
            <p>{order.ship_full_name}</p>
            <p><a href={`tel:${order.ship_phone.replace(/\s/g, "")}`} className="underline underline-offset-2">{order.ship_phone}</a></p>
            <p>{order.ship_line1}</p>
            {order.ship_line2 && <p>{order.ship_line2}</p>}
            <p>{order.ship_city}, {order.ship_region}</p>
            {order.ship_digital_address && <p>GPS: {order.ship_digital_address}</p>}
            {order.tracking_number && <p className="mt-3">Tracking: <strong>{order.tracking_number}</strong></p>}
          </section>
        </aside>
      </div>
    </div>
  );
}
