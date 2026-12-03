"use client";

import { useState } from "react";

import { dateTime, EmptyRow, Notice, PageHeader, Pagination, qs, Select, Table, useApi } from "@/components/admin/ui";

type Entry = {
  id: number; action: string; actor_email: string | null; entity_type: string | null; entity_id: string | null;
  changes: Record<string, unknown> | null; ip: string | null; note: string | null; created_at: string;
};
type Page = { items: Entry[]; total: number; page: number; pages: number };

const FILTERS: [string, string][] = [
  ["", "Everything"], ["order", "Orders"], ["payment", "Payments"], ["product", "Products"], ["stock", "Stock"],
  ["user", "Accounts & sign-ins"], ["coupon", "Coupons"], ["promotion", "Promotions"], ["review", "Reviews"],
  ["category", "Categories"], ["newsletter", "Newsletter"],
];

function summarise(changes: Record<string, unknown> | null): string {
  if (!changes) return "";
  return Object.entries(changes)
    .map(([k, v]) => (Array.isArray(v) && v.length === 2 ? `${k}: ${String(v[0])} → ${String(v[1])}` : `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`))
    .join(" · ");
}

export default function AuditPage() {
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, loading } = useApi<Page>(`/admin/audit${qs({ action, page })}`);
  return (
    <div>
      <PageHeader title="Audit log" description="A permanent record of sign-ins, payments and every admin change. It can't be edited from here." />
      <div className="mb-4"><Select label="Show" value={action} onChange={(v) => { setAction(v); setPage(1); }} options={FILTERS} /></div>
      <Notice message={error} />
      <Table busy={loading}>
        <thead><tr><th>When</th><th>What</th><th>Who</th><th>Details</th></tr></thead>
        <tbody>
          {data?.items.length === 0 && <EmptyRow cols={4}>No entries.</EmptyRow>}
          {data?.items.map((e) => (
            <tr key={e.id} className="align-top">
              <td className="whitespace-nowrap text-muted">{dateTime(e.created_at)}</td>
              <td><code className="text-xs">{e.action}</code>{e.entity_id && <p className="text-xs text-muted">{e.entity_type} {e.entity_id}</p>}</td>
              <td className="text-xs">{e.actor_email ?? "System"}{e.ip && <p className="text-muted">{e.ip}</p>}</td>
              <td className="max-w-md break-words text-xs text-ink-soft">{summarise(e.changes)}{e.note && <p>{e.note}</p>}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
    </div>
  );
}
