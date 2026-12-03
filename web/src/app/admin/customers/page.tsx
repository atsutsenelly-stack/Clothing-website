"use client";

import { useState } from "react";

import { dateTime, EmptyRow, errorMessage, Notice, PageHeader, Pagination, Pill, qs, SearchBox, Select, Table, useApi } from "@/components/admin/ui";
import { useAuth } from "@/context/auth";
import { api } from "@/lib/client";
import { formatCedis } from "@/lib/format";

type Customer = {
  id: number; email: string; first_name: string; last_name: string; phone: string | null; role: string; is_active: boolean;
  email_verified: boolean; order_count: number; total_spent_pesewas: number; created_at: string; last_login_at: string | null;
};
type Page = { items: Customer[]; total: number; page: number; pages: number };

export default function CustomersPage() {
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const { data, setData, error, loading } = useApi<Page>(`/admin/customers${qs({ q, role, page })}`);
  const [msg, setMsg] = useState("");

  async function update(c: Customer, body: { is_active?: boolean; role?: string }, confirmText: string) {
    if (!window.confirm(confirmText)) return;
    setMsg("");
    try {
      const updated = await api<Customer>(`/admin/customers/${c.id}`, { method: "PATCH", body });
      setData((d) => d && { ...d, items: d.items.map((x) => (x.id === c.id ? updated : x)) });
    } catch (e) {
      setMsg(errorMessage(e));
    }
  }

  return (
    <div>
      <PageHeader title="Customers" description="Spend counts verified payments only. Deactivating an account signs the person out everywhere." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onSearch={(v) => { setQ(v); setPage(1); }} placeholder="Name, email or phone" />
        <Select label="Role" value={role} onChange={(v) => { setRole(v); setPage(1); }} options={[["", "All"], ["customer", "Customers"], ["admin", "Administrators"]]} />
      </div>
      <Notice message={error || msg} />
      <Table busy={loading}>
        <thead><tr><th>Customer</th><th>Phone</th><th className="text-right">Orders</th><th className="text-right">Spent</th><th>Joined</th><th>Access</th></tr></thead>
        <tbody>
          {data?.items.length === 0 && <EmptyRow cols={6}>No customers match.</EmptyRow>}
          {data?.items.map((c) => (
            <tr key={c.id}>
              <td>
                <p className="font-medium">{c.first_name} {c.last_name} {c.role === "admin" && <Pill value="draft" label="Admin" />}</p>
                <p className="text-xs text-muted">{c.email}{!c.email_verified && " · not verified"}</p>
              </td>
              <td className="text-muted">{c.phone ?? "—"}</td>
              <td className="text-right tabular-nums">{c.order_count}</td>
              <td className="text-right tabular-nums">{formatCedis(c.total_spent_pesewas)}</td>
              <td className="whitespace-nowrap text-muted">{dateTime(c.created_at)}</td>
              <td>
                {c.id === user?.id ? <span className="text-xs text-muted">You</span> : (
                  <div className="flex flex-col items-start gap-1 text-xs">
                    <button type="button" className="underline"
                      onClick={() => update(c, { is_active: !c.is_active }, c.is_active ? `Deactivate ${c.email}? They will be signed out and can't sign in.` : `Reactivate ${c.email}?`)}>
                      {c.is_active ? "Deactivate" : "Reactivate"}
                    </button>
                    <button type="button" className="underline"
                      onClick={() => update(c, { role: c.role === "admin" ? "customer" : "admin" }, c.role === "admin" ? `Remove admin access from ${c.email}?` : `Give ${c.email} FULL admin access to orders, products and customers?`)}>
                      {c.role === "admin" ? "Remove admin" : "Make admin"}
                    </button>
                    {!c.is_active && <Pill value="inactive" label="Deactivated" />}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
    </div>
  );
}
