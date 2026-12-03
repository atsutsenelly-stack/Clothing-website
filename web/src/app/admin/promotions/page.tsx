"use client";

import { Trash2, Upload } from "lucide-react";
import { useState } from "react";

import { errorMessage, Notice, PageHeader, useApi } from "@/components/admin/ui";
import { api } from "@/lib/client";

type Promotion = {
  id: number; title: string; subtitle: string; image_url: string | null; link_url: string; cta_label: string;
  placement: string; starts_at: string | null; ends_at: string | null; is_active: boolean; sort_order: number;
};

const PLACEMENTS: [string, string][] = [["home_banner", "Homepage banner"], ["home_hero", "Homepage hero"], ["announcement", "Announcement bar"]];

export default function PromotionsPage() {
  const { data, setData, error, reload } = useApi<Promotion[]>("/admin/promotions");
  const [msg, setMsg] = useState<{ text: string; tone: "error" | "success" } | null>(null);

  async function run<T>(fn: () => Promise<T>, after?: (v: T) => void, ok?: string) {
    setMsg(null);
    try {
      const v = await fn();
      if (after) after(v);
      else reload();
      if (ok) setMsg({ text: ok, tone: "success" });
    } catch (e) {
      setMsg({ text: errorMessage(e), tone: "error" });
    }
  }
  const replace = (p: Promotion) => setData((list) => list?.map((x) => (x.id === p.id ? p : x)) ?? null);

  return (
    <div>
      <PageHeader title="Promotions" description="Banners shown on the homepage. Links must point to a page on this site (e.g. /shop/women)." />
      {msg && <Notice message={msg.text} tone={msg.tone} />}
      <Notice message={error} />

      <ul className="grid gap-4 md:grid-cols-2">
        {data?.length === 0 && <li className="bg-white p-8 text-center text-sm text-muted md:col-span-2">No promotions yet.</li>}
        {data?.map((p) => (
          <li key={p.id} className="bg-white">
            <div className="aspect-[16/6] bg-sand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.image_url && <img src={p.image_url} alt="" className="size-full object-cover" />}
            </div>
            <div className="space-y-2 p-4 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{p.title}</p>
                  {p.subtitle && <p className="text-ink-soft">{p.subtitle}</p>}
                  <p className="text-xs text-muted">{PLACEMENTS.find(([v]) => v === p.placement)?.[1]} · “{p.cta_label}” → {p.link_url}</p>
                </div>
                <button type="button" className="text-muted hover:text-danger" aria-label={`Delete ${p.title}`}
                  onClick={() => window.confirm(`Delete “${p.title}”?`) && run(() => api(`/admin/promotions/${p.id}`, { method: "DELETE" }), undefined, "Promotion deleted.")}>
                  <Trash2 className="size-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2">
                  <input type="checkbox" className="accent-terracotta" checked={p.is_active}
                    onChange={(e) => run(() => api<Promotion>(`/admin/promotions/${p.id}`, { method: "PATCH", body: { is_active: e.target.checked } }), replace)} />
                  Showing
                </label>
                <label className="flex cursor-pointer items-center gap-1 text-xs underline">
                  <Upload className="size-3.5" /> {p.image_url ? "Replace image" : "Add image"}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const fd = new FormData();
                    fd.append("file", file);
                    void run(() => api<Promotion>(`/admin/promotions/${p.id}/images`, { method: "POST", body: fd }), replace, "Image updated.");
                  }} />
                </label>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <form
        className="mt-6 grid gap-4 bg-white p-5 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fd = new FormData(form);
          void run(() => api("/admin/promotions", {
            method: "POST",
            body: { title: fd.get("title"), subtitle: fd.get("subtitle"), link_url: fd.get("link_url"), cta_label: fd.get("cta_label"), placement: fd.get("placement") },
          }), () => { form.reset(); reload(); }, "Promotion created — now add an image.");
        }}
      >
        <h2 className="font-sans text-base font-semibold sm:col-span-2">New promotion</h2>
        <label className="text-sm"><span className="label">Title</span><input name="title" required minLength={2} maxLength={120} className="field" /></label>
        <label className="text-sm"><span className="label">Subtitle</span><input name="subtitle" maxLength={255} className="field" /></label>
        <label className="text-sm"><span className="label">Link</span><input name="link_url" required defaultValue="/shop" pattern="/[^/].*|/" maxLength={300} className="field" /></label>
        <label className="text-sm"><span className="label">Button text</span><input name="cta_label" required defaultValue="Shop now" minLength={2} maxLength={40} className="field" /></label>
        <label className="text-sm"><span className="label">Where</span>
          <select name="placement" className="field">{PLACEMENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <div className="flex items-end"><button type="submit" className="btn-primary w-full">Create promotion</button></div>
      </form>
    </div>
  );
}
