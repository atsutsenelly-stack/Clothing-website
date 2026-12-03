"use client";

import { BadgeCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { dateTime, errorMessage, Notice, PageHeader, Pagination, Pill, qs, Select, useApi } from "@/components/admin/ui";
import { Stars } from "@/components/product/Reviews";
import { api } from "@/lib/client";

type Review = {
  id: number; rating: number; title: string; body: string; status: string; verified_purchase: boolean;
  author_name: string; author_email: string; product_name: string; product_slug: string; created_at: string;
};
type Page = { items: Review[]; total: number; page: number; pages: number };

export default function ReviewsPage() {
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<Page>(`/admin/reviews${qs({ status, page })}`);
  const [msg, setMsg] = useState("");

  async function act(r: Review, action: "approved" | "rejected" | "pending" | "delete") {
    if (action === "delete" && !window.confirm("Delete this review permanently?")) return;
    setMsg("");
    try {
      if (action === "delete") await api(`/admin/reviews/${r.id}`, { method: "DELETE" });
      else await api(`/admin/reviews/${r.id}`, { method: "PATCH", body: { status: action } });
      reload();
    } catch (e) {
      setMsg(errorMessage(e));
    }
  }

  return (
    <div>
      <PageHeader title="Reviews" description="Reviews stay hidden until approved. Only approved 4–5★ reviews can appear as homepage testimonials." />
      <div className="mb-4">
        <Select label="Show" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={[["pending", "Waiting for approval"], ["approved", "Approved"], ["rejected", "Rejected"], ["all", "All"]]} />
      </div>
      <Notice message={error || msg} />
      <ul className={`space-y-3 transition-opacity ${loading ? "opacity-60" : ""}`}>
        {data?.items.length === 0 && <li className="bg-white p-8 text-center text-sm text-muted">Nothing here.</li>}
        {data?.items.map((r) => (
          <li key={r.id} className="bg-white p-5 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <Stars value={r.rating} />
              <Pill value={r.status} />
              {r.verified_purchase && <span className="inline-flex items-center gap-1 text-xs text-forest"><BadgeCheck className="size-3.5" /> Verified purchase</span>}
              <span className="text-xs text-muted">{dateTime(r.created_at)}</span>
            </div>
            {r.title && <p className="mt-2 font-semibold">{r.title}</p>}
            {/* Shown as plain text — never rendered as HTML. */}
            {r.body && <p className="mt-1 whitespace-pre-line text-ink-soft">{r.body}</p>}
            <p className="mt-2 text-xs text-muted">
              {r.author_name} ({r.author_email}) on <Link href={`/product/${r.product_slug}`} className="underline" target="_blank">{r.product_name}</Link>
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {r.status !== "approved" && <button type="button" className="btn-primary px-3 py-1.5 text-xs" onClick={() => act(r, "approved")}>Approve</button>}
              {r.status !== "rejected" && <button type="button" className="btn-outline px-3 py-1.5 text-xs" onClick={() => act(r, "rejected")}>Reject</button>}
              <button type="button" className="px-3 py-1.5 text-xs text-muted underline hover:text-danger" onClick={() => act(r, "delete")}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
      {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
    </div>
  );
}
