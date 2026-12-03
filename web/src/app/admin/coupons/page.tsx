"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";

import { dateTime, EmptyRow, errorMessage, fromLocalInput, Notice, PageHeader, Pill, Table, toPesewas, useApi } from "@/components/admin/ui";
import { api } from "@/lib/client";
import { formatCedis } from "@/lib/format";

type Coupon = {
  id: number; code: string; kind: "percent" | "fixed"; value: number; min_subtotal_pesewas: number; max_uses: number | null;
  used_count: number; starts_at: string | null; ends_at: string | null; is_active: boolean;
};

export default function CouponsPage() {
  const { data, error, loading, reload } = useApi<Coupon[]>("/admin/coupons");
  const [msg, setMsg] = useState<{ text: string; tone: "error" | "success" } | null>(null);
  const [kind, setKind] = useState<"percent" | "fixed">("percent");

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setMsg(null);
    try {
      await fn();
      reload();
      if (ok) setMsg({ text: ok, tone: "success" });
    } catch (e) {
      setMsg({ text: errorMessage(e), tone: "error" });
    }
  }

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const raw = String(fd.get("value") ?? "");
    const value = kind === "percent" ? Number(raw) : toPesewas(raw);
    const max = String(fd.get("max_uses") ?? "");
    await run(() => api("/admin/coupons", {
      method: "POST",
      body: {
        code: fd.get("code"), kind, value, min_subtotal_pesewas: toPesewas(String(fd.get("min") ?? "")) ?? 0,
        max_uses: max ? Number(max) : null, starts_at: fromLocalInput(String(fd.get("starts") ?? "")), ends_at: fromLocalInput(String(fd.get("ends") ?? "")),
      },
    }).then(() => form.reset()), "Coupon created.");
  }

  return (
    <div>
      <PageHeader title="Coupons" description="Discounts are checked and applied by the server at checkout. Usage is counted only when an order is paid." />
      {msg && <Notice message={msg.text} tone={msg.tone} />}
      <Notice message={error} />
      <Table busy={loading}>
        <thead><tr><th>Code</th><th>Discount</th><th>Minimum spend</th><th>Used</th><th>Valid</th><th>Active</th><th /></tr></thead>
        <tbody>
          {data?.length === 0 && <EmptyRow cols={7}>No coupons yet.</EmptyRow>}
          {data?.map((c) => (
            <tr key={c.id}>
              <td className="font-mono font-semibold">{c.code}</td>
              <td>{c.kind === "percent" ? `${c.value}% off` : `${formatCedis(c.value)} off`}</td>
              <td className="tabular-nums">{c.min_subtotal_pesewas ? formatCedis(c.min_subtotal_pesewas) : "—"}</td>
              <td className="tabular-nums">{c.used_count}{c.max_uses ? ` / ${c.max_uses}` : ""}</td>
              <td className="text-xs text-muted">{c.starts_at || c.ends_at ? `${dateTime(c.starts_at)} → ${dateTime(c.ends_at)}` : "Always"}</td>
              <td>
                <label className="flex items-center gap-2">
                  <input type="checkbox" className="accent-terracotta" checked={c.is_active} aria-label={`${c.code} active`}
                    onChange={(e) => run(() => api(`/admin/coupons/${c.id}`, { method: "PATCH", body: { is_active: e.target.checked } }))} />
                  {!c.is_active && <Pill value="inactive" label="Off" />}
                </label>
              </td>
              <td className="text-right">
                <button type="button" className="text-muted hover:text-danger" aria-label={`Delete ${c.code}`}
                  onClick={() => window.confirm(`Delete ${c.code}?`) && run(() => api(`/admin/coupons/${c.id}`, { method: "DELETE" }), "Coupon deleted.")}>
                  <Trash2 className="size-4" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>

      <form onSubmit={create} className="mt-6 grid gap-4 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
        <h2 className="font-sans text-base font-semibold sm:col-span-2 lg:col-span-4">New coupon</h2>
        <label className="text-sm"><span className="label">Code</span><input name="code" required minLength={3} maxLength={40} pattern="[A-Za-z0-9_\-]+" className="field uppercase" placeholder="AKWAABA10" /></label>
        <label className="text-sm"><span className="label">Type</span>
          <select className="field" value={kind} onChange={(e) => setKind(e.target.value as "percent" | "fixed")}>
            <option value="percent">Percentage off</option><option value="fixed">Fixed amount off (GH₵)</option>
          </select>
        </label>
        <label className="text-sm"><span className="label">{kind === "percent" ? "Percent (1–90)" : "Amount (GH₵)"}</span>
          <input name="value" required inputMode="decimal" className="field" {...(kind === "percent" ? { type: "number", min: 1, max: 90 } : { pattern: "[0-9]+([.][0-9]{1,2})?" })} />
        </label>
        <label className="text-sm"><span className="label">Minimum spend (GH₵, optional)</span><input name="min" inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" className="field" /></label>
        <label className="text-sm"><span className="label">Max uses (optional)</span><input name="max_uses" type="number" min={1} className="field" /></label>
        <label className="text-sm"><span className="label">Starts (optional)</span><input name="starts" type="datetime-local" className="field" /></label>
        <label className="text-sm"><span className="label">Ends (optional)</span><input name="ends" type="datetime-local" className="field" /></label>
        <div className="flex items-end"><button type="submit" className="btn-primary w-full">Create coupon</button></div>
      </form>
    </div>
  );
}
