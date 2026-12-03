"use client";

import Link from "next/link";
import { useState } from "react";

import { dateTime, EmptyRow, Notice, PageHeader, Pagination, Pill, qs, SearchBox, Select, Table, useApi } from "@/components/admin/ui";
import { formatCedis } from "@/lib/format";

type Payment = {
  id: number; order_number: string; reference: string; amount_pesewas: number; currency: string; status: string;
  channel: string | null; gateway_response: string | null; paid_at: string | null; created_at: string;
};
type Page = { items: Payment[]; total: number; page: number; pages: number };

export default function PaymentsPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, loading } = useApi<Page>(`/admin/payments${qs({ q, status, page })}`);
  return (
    <div>
      <PageHeader title="Payments" description="Every Paystack attempt. A payment only counts once our server has verified it with Paystack. Refunds are made from the Paystack dashboard." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onSearch={(v) => { setQ(v); setPage(1); }} placeholder="Reference or order number" />
        <Select label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={[["", "All"], ["success", "Successful"], ["initialized", "Started"], ["failed", "Failed"], ["abandoned", "Abandoned"]]} />
      </div>
      <Notice message={error} />
      <Table busy={loading}>
        <thead><tr><th>Reference</th><th>Order</th><th>Status</th><th>Channel</th><th className="text-right">Amount</th><th>When</th></tr></thead>
        <tbody>
          {data?.items.length === 0 && <EmptyRow cols={6}>No payments yet.</EmptyRow>}
          {data?.items.map((p) => (
            <tr key={p.id}>
              <td><code className="text-xs">{p.reference}</code>{p.gateway_response && <p className="text-xs text-muted">{p.gateway_response}</p>}</td>
              <td><Link href={`/admin/orders/${p.order_number}`} className="underline-offset-4 hover:underline">{p.order_number}</Link></td>
              <td><Pill value={p.status} /></td>
              <td className="text-muted">{p.channel?.replace(/_/g, " ") ?? "—"}</td>
              <td className="text-right tabular-nums">{formatCedis(p.amount_pesewas)}</td>
              <td className="whitespace-nowrap text-muted">{dateTime(p.paid_at ?? p.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
    </div>
  );
}
