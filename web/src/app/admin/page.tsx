"use client";

import { AlertTriangle, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { BarList, RevenueChart, StatTile, type DayPoint } from "@/components/admin/charts";
import { dateTime, Notice, PageHeader, Pill, useApi } from "@/components/admin/ui";
import { formatCedis } from "@/lib/format";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/lib/types";

type Stats = {
  days: number;
  revenue_pesewas: number;
  previous_revenue_pesewas: number;
  orders: number;
  previous_orders: number;
  average_order_pesewas: number;
  new_customers: number;
  total_customers: number;
  awaiting_payment: number;
  to_fulfil: number;
  low_stock_variants: number;
  out_of_stock_variants: number;
  pending_reviews: number;
  newsletter_subscribers: number;
  series: DayPoint[];
  top_products: { name: string; sku: string; quantity: number; revenue_pesewas: number }[];
  status_counts: Record<string, number>;
  recent_orders: { number: string; customer: string; status: OrderStatus; total_pesewas: number; created_at: string }[];
};

const RANGES = [7, 30, 90] as const;

export default function AdminDashboard() {
  const [days, setDays] = useState<number>(30);
  const { data, error, loading } = useApi<Stats>(`/admin/stats?days=${days}`);
  const period = `previous ${days} days`;

  return (
    <div>
      <PageHeader title="Dashboard" description="How the shop is doing. Figures count verified payments only." />

      {/* One filter row, above everything it scopes. */}
      <div className="mb-6 flex items-center gap-1" role="group" aria-label="Date range">
        {RANGES.map((r) => (
          <button key={r} type="button" onClick={() => setDays(r)} aria-pressed={days === r}
            className={`px-3 py-1.5 text-sm ${days === r ? "bg-ink font-semibold text-ivory" : "bg-white hover:bg-stone/60"}`}>
            Last {r} days
          </button>
        ))}
      </div>

      <Notice message={error} />
      {!data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-28 animate-pulse bg-white" />)}</div>
      ) : (
        <div className={`space-y-6 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <div className="grid gap-px bg-stone sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="Revenue" value={formatCedis(data.revenue_pesewas)} current={data.revenue_pesewas} previous={data.previous_revenue_pesewas} period={period} />
            <StatTile label="Paid orders" value={data.orders.toLocaleString()} current={data.orders} previous={data.previous_orders} period={period} />
            <StatTile label="Average order" value={formatCedis(data.average_order_pesewas)} hint={`Across ${data.orders} paid order${data.orders === 1 ? "" : "s"}`} />
            <StatTile label="New customers" value={data.new_customers.toLocaleString()} hint={`${data.total_customers.toLocaleString()} customers in total`} />
          </div>

          <Attention data={data} />

          <RevenueChart data={data.series} busy={loading} />

          <div className="grid gap-6 lg:grid-cols-2">
            <BarList
              title="Best sellers"
              subtitle={`By revenue, last ${days} days`}
              empty="No paid orders in this period yet."
              items={data.top_products.map((p) => ({
                key: p.sku, label: p.name, value: p.revenue_pesewas, display: formatCedis(p.revenue_pesewas),
                detail: `${p.quantity} sold · ${p.sku}`,
              }))}
            />
            <BarList
              title="Orders by status"
              subtitle={`Orders placed in the last ${days} days`}
              empty="No orders in this period yet."
              items={Object.entries(data.status_counts)
                .sort((a, b) => b[1] - a[1])
                .map(([s, n]) => ({ key: s, label: ORDER_STATUS_LABELS[s as OrderStatus] ?? s, value: n, display: n.toLocaleString() }))}
            />
          </div>

          <section className="bg-white p-5" aria-labelledby="recent-heading">
            <div className="mb-3 flex items-center justify-between">
              <h2 id="recent-heading" className="font-sans text-base font-semibold">Latest orders</h2>
              <Link href="/admin/orders" className="text-sm underline underline-offset-4">All orders</Link>
            </div>
            {data.recent_orders.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">No orders yet.</p>
            ) : (
              <ul className="divide-y divide-stone">
                {data.recent_orders.map((o) => (
                  <li key={o.number}>
                    <Link href={`/admin/orders/${o.number}`} className="flex items-center gap-4 py-3 text-sm hover:bg-ivory">
                      <span className="w-40 font-medium">{o.number}</span>
                      <span className="flex-1 truncate text-ink-soft">{o.customer}</span>
                      <Pill value={o.status} label={ORDER_STATUS_LABELS[o.status]} />
                      <span className="w-28 text-right font-semibold tabular-nums">{formatCedis(o.total_pesewas)}</span>
                      <span className="hidden w-40 text-right text-muted md:inline">{dateTime(o.created_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function Attention({ data }: { data: Stats }) {
  const items = [
    { n: data.to_fulfil, label: "to pack and send", href: "/admin/orders?status=paid" },
    { n: data.awaiting_payment, label: "awaiting payment", href: "/admin/orders?status=pending_payment" },
    { n: data.out_of_stock_variants, label: "sizes out of stock", href: "/admin/products?stock=out" },
    { n: data.low_stock_variants, label: "sizes running low (≤3)", href: "/admin/products?stock=low" },
    { n: data.pending_reviews, label: "reviews to moderate", href: "/admin/reviews" },
  ].filter((i) => i.n > 0);
  if (!items.length) return null;
  return (
    <section aria-labelledby="attention-heading" className="border border-gold/60 bg-white p-5">
      <h2 id="attention-heading" className="flex items-center gap-2 font-sans text-base font-semibold">
        <AlertTriangle className="size-4 text-gold" aria-hidden /> Needs attention
      </h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((i) => (
          <li key={i.label}>
            <Link href={i.href} className="flex items-center justify-between gap-3 bg-ivory px-3 py-2 text-sm hover:bg-sand">
              <span><strong className="tabular-nums">{i.n}</strong> {i.label}</span>
              <ChevronRight className="size-4 text-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
