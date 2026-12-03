"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { dateTime, EmptyRow, Notice, PageHeader, Pagination, Pill, qs, SearchBox, Select, Table, useApi } from "@/components/admin/ui";
import { formatCedis } from "@/lib/format";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/lib/types";

type Row = { number: string; customer: string; email: string; status: OrderStatus; payment_status: string; total_pesewas: number; item_count: number; created_at: string };
type Page = { items: Row[]; total: number; page: number; pages: number };

export default function AdminOrdersPage() {
  return (
    <Suspense>
      <Orders />
    </Suspense>
  );
}

function Orders() {
  const params = useSearchParams();
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, loading } = useApi<Page>(`/admin/orders${qs({ status, q, page })}`);

  return (
    <div>
      <PageHeader title="Orders" description="Paid orders need packing and sending. Unpaid orders don't reserve stock." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onSearch={(v) => { setQ(v); setPage(1); }} placeholder="Order number, email, name or phone" />
        <Select label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={[["", "All"], ...Object.entries(ORDER_STATUS_LABELS)]} />
      </div>
      <Notice message={error} />
      <Table busy={loading}>
        <thead>
          <tr><th>Order</th><th>Customer</th><th>Status</th><th>Items</th><th className="text-right">Total</th><th>Placed</th></tr>
        </thead>
        <tbody>
          {data?.items.length === 0 && <EmptyRow cols={6}>No orders match.</EmptyRow>}
          {data?.items.map((o) => (
            <tr key={o.number} className="hover:bg-ivory">
              <td><Link href={`/admin/orders/${o.number}`} className="font-medium underline-offset-4 hover:underline">{o.number}</Link></td>
              <td><p>{o.customer}</p><p className="text-xs text-muted">{o.email}</p></td>
              <td><Pill value={o.status} label={ORDER_STATUS_LABELS[o.status]} /></td>
              <td className="tabular-nums">{o.item_count}</td>
              <td className="text-right font-semibold tabular-nums">{formatCedis(o.total_pesewas)}</td>
              <td className="whitespace-nowrap text-muted">{dateTime(o.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
    </div>
  );
}
