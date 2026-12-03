"use client";

import { ChevronRight, Package } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { api } from "@/lib/client";
import { formatCedis } from "@/lib/format";
import { ORDER_STATUS_LABELS, type OrderSummary } from "@/lib/types";

type OrderPage = { items: OrderSummary[]; total: number; page: number; pages: number };

export function formatDate(iso: string, withTime = false) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export function StatusBadge({ status }: { status: OrderSummary["status"] }) {
  const tone =
    status === "pending_payment" ? "bg-gold/20 text-ink" :
    status === "cancelled" || status === "refunded" ? "bg-stone text-ink-soft" :
    status === "delivered" ? "bg-forest text-ivory" : "bg-forest/15 text-forest";
  return <span className={`inline-block px-2 py-0.5 text-xs font-semibold ${tone}`}>{ORDER_STATUS_LABELS[status] ?? status}</span>;
}

export function OrderList() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<OrderPage | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<OrderPage>(`/orders?page=${page}`)
      .then(setData)
      .catch(() => setError("We couldn't load your orders. Please try again."));
  }, [page]);

  return (
    <div>
      <h2 className="text-2xl font-semibold">Order history</h2>
      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
      {!data && !error && <div className="mt-6 h-40 animate-pulse bg-stone/40" />}
      {data && data.items.length === 0 && (
        <div className="mt-6 border border-dashed border-stone px-6 py-12 text-center">
          <Package className="mx-auto size-10 text-muted" aria-hidden />
          <p className="mt-4 text-ink-soft">You haven&apos;t placed any orders yet.</p>
          <Link href="/shop" className="btn-primary mt-6">Start shopping</Link>
        </div>
      )}
      {data && data.items.length > 0 && (
        <>
          <ul className="mt-6 divide-y divide-stone border-y border-stone">
            {data.items.map((o) => (
              <li key={o.number}>
                <Link href={`/account/orders/${o.number}`} className="flex items-center gap-4 py-4 hover:bg-white">
                  <div className="flex-1">
                    <p className="font-semibold">{o.number}</p>
                    <p className="text-sm text-muted">
                      {formatDate(o.created_at)} · {o.item_count} item{o.item_count === 1 ? "" : "s"}
                    </p>
                  </div>
                  <StatusBadge status={o.status} />
                  <p className="w-28 text-right font-semibold">{formatCedis(o.total_pesewas)}</p>
                  <ChevronRight className="size-4 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          {data.pages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-4 text-sm">
              <button type="button" className="btn-outline py-2" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span>Page {data.page} of {data.pages}</span>
              <button type="button" className="btn-outline py-2" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
