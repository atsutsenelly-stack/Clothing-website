"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";

import { EmptyRow, errorMessage, Notice, PageHeader, Table, useApi } from "@/components/admin/ui";
import { api } from "@/lib/client";

type Category = { id: number; slug: string; name: string; parent_id: number | null; sort_order: number; is_active: boolean; product_count: number };
type Size = { id: number; code: string; label: string; group: string; sort_order: number };
type Colour = { id: number; name: string; hex: string | null };

export default function CategoriesPage() {
  const cats = useApi<Category[]>("/admin/categories");
  const sizes = useApi<Size[]>("/admin/sizes");
  const colours = useApi<Colour[]>("/admin/colours");
  const [msg, setMsg] = useState<{ text: string; tone: "error" | "success" } | null>(null);

  async function run(fn: () => Promise<unknown>, done: () => void, ok?: string) {
    setMsg(null);
    try {
      await fn();
      done();
      if (ok) setMsg({ text: ok, tone: "success" });
    } catch (e) {
      setMsg({ text: errorMessage(e), tone: "error" });
    }
  }

  const departments = cats.data?.filter((c) => !c.parent_id) ?? [];
  const byParent = (id: number) => cats.data?.filter((c) => c.parent_id === id) ?? [];

  return (
    <div className="space-y-8">
      <PageHeader title="Categories & sizes" description="Departments (Women, Men, Kids) hold categories. Hidden categories disappear from the shop menus." />
      {msg && <Notice message={msg.text} tone={msg.tone} />}

      <section>
        <h2 className="mb-3 font-sans text-lg font-semibold">Categories</h2>
        <Table busy={cats.loading}>
          <thead><tr><th>Name</th><th>Web address</th><th className="text-right">Products</th><th>Visible</th><th /></tr></thead>
          <tbody>
            {departments.flatMap((d) => [d, ...byParent(d.id)]).map((c) => (
              <tr key={c.id}>
                <td className={c.parent_id ? "pl-8" : "font-semibold"}>{c.parent_id ? "— " : ""}{c.name}</td>
                <td className="text-muted">/shop/{c.slug}</td>
                <td className="text-right tabular-nums">{c.product_count}</td>
                <td>
                  <input type="checkbox" className="accent-terracotta" checked={c.is_active} aria-label={`Show ${c.name} in the shop`}
                    onChange={(e) => run(() => api(`/admin/categories/${c.id}`, { method: "PATCH", body: { is_active: e.target.checked } }), cats.reload)} />
                </td>
                <td className="text-right">
                  <button type="button" className="text-muted hover:text-danger" aria-label={`Delete ${c.name}`}
                    onClick={() => window.confirm(`Delete ${c.name}?`) && run(() => api(`/admin/categories/${c.id}`, { method: "DELETE" }), cats.reload, "Category deleted.")}>
                    <Trash2 className="size-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const fd = new FormData(form);
            const parent = String(fd.get("parent") ?? "");
            void run(() => api("/admin/categories", { method: "POST", body: { name: fd.get("name"), parent_id: parent ? Number(parent) : null } }),
              () => { form.reset(); cats.reload(); }, "Category added.");
          }}
        >
          <label className="text-sm"><span className="label">New category</span><input name="name" required minLength={2} maxLength={80} className="field py-2" /></label>
          <label className="text-sm">
            <span className="label">Inside</span>
            <select name="parent" className="field py-2">
              <option value="">(new department)</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
          <button type="submit" className="btn-outline py-2">Add</button>
        </form>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 font-sans text-lg font-semibold">Sizes</h2>
          <Table busy={sizes.loading}>
            <thead><tr><th>Code</th><th>Label</th><th>Group</th><th /></tr></thead>
            <tbody>
              {sizes.data?.length === 0 && <EmptyRow cols={4}>No sizes yet.</EmptyRow>}
              {sizes.data?.map((s) => (
                <tr key={s.id}>
                  <td className="font-medium">{s.code}</td><td>{s.label}</td><td className="text-muted">{s.group}</td>
                  <td className="text-right">
                    <button type="button" className="text-muted hover:text-danger" aria-label={`Delete size ${s.label}`}
                      onClick={() => run(() => api(`/admin/sizes/${s.id}`, { method: "DELETE" }), sizes.reload, "Size deleted.")}>
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const fd = new FormData(form);
            void run(() => api("/admin/sizes", { method: "POST", body: { code: fd.get("code"), label: fd.get("label"), group: fd.get("group"), sort_order: (sizes.data?.length ?? 0) + 1 } }),
              () => { form.reset(); sizes.reload(); }, "Size added.");
          }}>
            <label className="text-sm"><span className="label">Code</span><input name="code" required maxLength={16} pattern="[A-Za-z0-9\-]+" className="field w-24 py-2" placeholder="2-3Y" /></label>
            <label className="text-sm"><span className="label">Label</span><input name="label" required maxLength={40} className="field w-36 py-2" placeholder="2–3 years" /></label>
            <label className="text-sm"><span className="label">Group</span>
              <select name="group" className="field py-2"><option value="adult">Adult</option><option value="kids">Kids</option></select>
            </label>
            <button type="submit" className="btn-outline py-2">Add</button>
          </form>
        </section>

        <section>
          <h2 className="mb-3 font-sans text-lg font-semibold">Colours</h2>
          <Table busy={colours.loading}>
            <thead><tr><th>Colour</th><th /></tr></thead>
            <tbody>
              {colours.data?.length === 0 && <EmptyRow cols={2}>No colours yet. Colours are optional.</EmptyRow>}
              {colours.data?.map((c) => (
                <tr key={c.id}>
                  <td><span className="mr-2 inline-block size-3 border border-stone align-middle" style={{ background: c.hex ?? "transparent" }} aria-hidden />{c.name}</td>
                  <td className="text-right">
                    <button type="button" className="text-muted hover:text-danger" aria-label={`Delete colour ${c.name}`}
                      onClick={() => run(() => api(`/admin/colours/${c.id}`, { method: "DELETE" }), colours.reload, "Colour deleted.")}>
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const fd = new FormData(form);
            void run(() => api("/admin/colours", { method: "POST", body: { name: fd.get("name"), hex: fd.get("hex") } }),
              () => { form.reset(); colours.reload(); }, "Colour added.");
          }}>
            <label className="text-sm"><span className="label">Name</span><input name="name" required minLength={2} maxLength={40} className="field py-2" /></label>
            <label className="text-sm"><span className="label">Swatch</span><input name="hex" type="color" defaultValue="#b4532a" className="h-10 w-14 border border-stone bg-white" /></label>
            <button type="submit" className="btn-outline py-2">Add</button>
          </form>
        </section>
      </div>
    </div>
  );
}
