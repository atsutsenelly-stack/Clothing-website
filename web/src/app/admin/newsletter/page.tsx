"use client";

import { Download } from "lucide-react";
import { useState } from "react";

import { dateTime, EmptyRow, Notice, PageHeader, Pagination, Table, useApi } from "@/components/admin/ui";

type Page = { items: { email: string; created_at: string }[]; total: number; page: number; pages: number };

export default function NewsletterPage() {
  const [page, setPage] = useState(1);
  const { data, error, loading } = useApi<Page>(`/admin/newsletter?page=${page}`);
  return (
    <div>
      <PageHeader
        title="Newsletter"
        description="People who opted in. Unsubscribed addresses are excluded. Exports are recorded in the audit log."
        actions={
          // Same-origin GET with the session cookie; the server sets the download filename.
          <a href="/api/v1/admin/newsletter/export" className="btn-outline py-2"><Download className="size-4" /> Export CSV</a>
        }
      />
      <Notice message={error} />
      <Table busy={loading}>
        <thead><tr><th>Email</th><th>Subscribed</th></tr></thead>
        <tbody>
          {data?.items.length === 0 && <EmptyRow cols={2}>No subscribers yet.</EmptyRow>}
          {data?.items.map((s) => (
            <tr key={s.email}><td>{s.email}</td><td className="text-muted">{dateTime(s.created_at)}</td></tr>
          ))}
        </tbody>
      </Table>
      {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
    </div>
  );
}
