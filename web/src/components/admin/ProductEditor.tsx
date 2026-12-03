"use client";

import { ArrowLeft, ExternalLink, Star, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { errorMessage, Notice, PageHeader, Pill, toCedis, toPesewas, useApi } from "@/components/admin/ui";
import { api } from "@/lib/client";

type Variant = { id: number; sku: string; size_id: number; size: string; colour_id: number | null; colour: string | null; stock: number; is_active: boolean };
type Image = { id: number; url: string; thumbnail: string | null; alt: string; sort_order: number };
type Product = {
  id: number; sku: string; slug: string; name: string; description: string; category_id: number; price_pesewas: number;
  compare_at_pesewas: number | null; status: string; is_featured: boolean; is_bestseller: boolean; stock: number;
  images: Image[]; variants: Variant[];
};
type Category = { id: number; name: string; parent_id: number | null; slug: string };
type Size = { id: number; code: string; label: string; group: string };
type Colour = { id: number; name: string };

type Form = {
  sku: string; name: string; description: string; category_id: string; price: string; compare: string;
  status: string; is_featured: boolean; is_bestseller: boolean; size_ids: number[]; initial_stock: string;
};

const fromProduct = (p: Product): Form => ({
  sku: p.sku, name: p.name, description: p.description, category_id: String(p.category_id), price: toCedis(p.price_pesewas),
  compare: toCedis(p.compare_at_pesewas), status: p.status, is_featured: p.is_featured, is_bestseller: p.is_bestseller,
  size_ids: [], initial_stock: "0",
});

const EMPTY: Form = { sku: "", name: "", description: "", category_id: "", price: "", compare: "", status: "draft",
  is_featured: false, is_bestseller: false, size_ids: [], initial_stock: "0" };

export function ProductEditor({ id }: { id: number | null }) {
  const { data: product, setData, error: loadError } = useApi<Product>(id ? `/admin/products/${id}` : null);
  if (id && !product) return loadError ? <Notice message={loadError} /> : <div className="h-64 animate-pulse bg-white" aria-busy="true" />;
  return <Editor key={product?.id ?? "new"} product={product} onChange={setData} />;
}

function Editor({ product, onChange }: { product: Product | null; onChange: (p: Product) => void }) {
  const router = useRouter();
  const { data: categories } = useApi<Category[]>("/admin/categories");
  const { data: sizes } = useApi<Size[]>("/admin/sizes");
  const [form, setForm] = useState<Form>(product ? fromProduct(product) : EMPTY);
  const [msg, setMsg] = useState<{ text: string; tone: "error" | "success" } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const price = toPesewas(form.price);
    const compare = form.compare.trim() ? toPesewas(form.compare) : null;
    if (price === null) return setMsg({ text: "Enter a valid price.", tone: "error" });
    setBusy(true);
    setMsg(null);
    try {
      if (!product) {
        const created = await api<Product>("/admin/products", {
          method: "POST",
          body: {
            sku: form.sku, name: form.name, description: form.description, category_id: Number(form.category_id),
            price_pesewas: price, compare_at_pesewas: compare, status: form.status, is_featured: form.is_featured,
            is_bestseller: form.is_bestseller, size_ids: form.size_ids, initial_stock: Number(form.initial_stock) || 0,
          },
        });
        router.push(`/admin/products/${created.id}`);
        return;
      }
      const updated = await api<Product>(`/admin/products/${product.id}`, {
        method: "PATCH",
        body: {
          name: form.name, description: form.description, category_id: Number(form.category_id), price_pesewas: price,
          compare_at_pesewas: compare ?? 0, status: form.status, is_featured: form.is_featured, is_bestseller: form.is_bestseller,
        },
      });
      onChange(updated);
      setMsg({ text: "Saved.", tone: "success" });
    } catch (err) {
      setMsg({ text: errorMessage(err), tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function archive() {
    if (!product || !window.confirm("Archive this product? It will disappear from the shop. Past orders are kept.")) return;
    try {
      onChange(await api<Product>(`/admin/products/${product.id}`, { method: "DELETE" }));
      setForm((f) => ({ ...f, status: "archived" }));
    } catch (err) {
      setMsg({ text: errorMessage(err), tone: "error" });
    }
  }

  return (
    <div>
      <Link href="/admin/products" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" /> Products</Link>
      <PageHeader
        title={product ? product.name : "New product"}
        description={product ? `SKU ${product.sku}` : "Start as a draft, add photos and stock, then make it active."}
        actions={product && (
          <>
            {product.status === "active" && (
              <Link href={`/product/${product.slug}`} target="_blank" className="btn-outline py-2"><ExternalLink className="size-4" /> View in shop</Link>
            )}
            {product.status !== "archived" && <button type="button" className="btn-outline py-2" onClick={archive}>Archive</button>}
          </>
        )}
      />
      {msg && <Notice message={msg.text} tone={msg.tone} />}

      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <form onSubmit={save} className="space-y-4 bg-white p-5">
          <h2 className="font-sans text-base font-semibold">Details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {!product && (
              <div>
                <label htmlFor="sku" className="label">SKU</label>
                <input id="sku" className="field" required pattern="[A-Za-z0-9][A-Za-z0-9\-]{1,39}" maxLength={40} value={form.sku}
                  onChange={(e) => set("sku", e.target.value)} placeholder="e.g. women-085" aria-describedby="sku-hint" />
                <p id="sku-hint" className="mt-1 text-xs text-muted">Letters, numbers and dashes. Can&apos;t be changed later.</p>
              </div>
            )}
            <div className={product ? "sm:col-span-2" : ""}>
              <label htmlFor="name" className="label">Name</label>
              <input id="name" className="field" required minLength={2} maxLength={160} value={form.name} onChange={(e) => set("name", e.target.value)} />
            </div>
          </div>
          <div>
            <label htmlFor="description" className="label">Description</label>
            <textarea id="description" className="field min-h-32" maxLength={5000} value={form.description} onChange={(e) => set("description", e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="category" className="label">Category</label>
              <select id="category" className="field" required value={form.category_id} onChange={(e) => set("category_id", e.target.value)}>
                <option value="">Choose…</option>
                {categories?.map((c) => <option key={c.id} value={c.id}>{c.parent_id ? `— ${c.name}` : c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="price" className="label">Price (GH₵)</label>
              <input id="price" className="field" required inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" value={form.price} onChange={(e) => set("price", e.target.value)} />
            </div>
            <div>
              <label htmlFor="compare" className="label">Was price (GH₵, optional)</label>
              <input id="compare" className="field" inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" value={form.compare} onChange={(e) => set("compare", e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <label className="flex items-center gap-2 text-sm">
              <span className="text-muted">Status</span>
              <select className="field w-auto py-2" value={form.status} onChange={(e) => set("status", e.target.value)}>
                <option value="draft">Draft (hidden)</option>
                <option value="active">Active (in the shop)</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-terracotta" checked={form.is_featured} onChange={(e) => set("is_featured", e.target.checked)} /> Featured
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-terracotta" checked={form.is_bestseller} onChange={(e) => set("is_bestseller", e.target.checked)} /> Best seller
            </label>
          </div>
          {!product && (
            <fieldset className="space-y-2">
              <legend className="label">Sizes</legend>
              <div className="flex flex-wrap gap-2">
                {sizes?.map((s) => (
                  <label key={s.id} className={`cursor-pointer border px-3 py-1.5 text-sm ${form.size_ids.includes(s.id) ? "border-ink bg-ink text-ivory" : "border-stone"}`}>
                    <input type="checkbox" className="sr-only" checked={form.size_ids.includes(s.id)}
                      onChange={(e) => set("size_ids", e.target.checked ? [...form.size_ids, s.id] : form.size_ids.filter((x) => x !== s.id))} />
                    {s.label}
                  </label>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm">
                <span className="text-muted">Starting stock per size</span>
                <input type="number" min={0} max={100000} className="field w-24 py-1.5" value={form.initial_stock} onChange={(e) => set("initial_stock", e.target.value)} />
              </label>
            </fieldset>
          )}
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving…" : product ? "Save changes" : "Create product"}</button>
        </form>

        {product && (
          <div className="space-y-6">
            <Images product={product} onChange={onChange} />
            <Stock product={product} onChange={onChange} sizes={sizes ?? []} />
          </div>
        )}
      </div>
    </div>
  );
}

function Images({ product, onChange }: { product: Product; onChange: (p: Product) => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const images = [...product.images].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const file = fd.get("file");
    if (!(file instanceof File) || !file.size) return setError("Choose an image first.");
    if (file.size > 5_000_000) return setError("Images must be 5 MB or smaller.");
    setBusy(true);
    setError("");
    try {
      onChange(await api<Product>(`/admin/products/${product.id}/images`, { method: "POST", body: fd }));
      form.reset();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const run = async (fn: () => Promise<Product>) => {
    setError("");
    try {
      onChange(await fn());
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <section className="bg-white p-5" aria-labelledby="images-heading">
      <h2 id="images-heading" className="mb-1 font-sans text-base font-semibold">Photos</h2>
      <p className="mb-3 text-xs text-muted">The first photo is the main one. JPEG, PNG or WebP, up to 5 MB — we convert and resize them.</p>
      <Notice message={error} />
      {images.length === 0 ? <p className="mb-3 text-sm text-danger">No photos yet — add one before making the product active.</p> : (
        <ul className="mb-4 grid grid-cols-3 gap-3">
          {images.map((img, i) => (
            <li key={img.id} className="group relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.thumbnail ?? img.url} alt={img.alt} className="aspect-[3/4] w-full bg-sand object-cover" />
              {i === 0 && <span className="absolute left-1 top-1 bg-ink px-1.5 py-0.5 text-[10px] font-semibold text-ivory">Main</span>}
              <div className="mt-1 flex justify-between">
                {i > 0 ? (
                  <button type="button" className="text-xs underline" aria-label={`Make photo ${i + 1} the main photo`}
                    onClick={() => run(() => api<Product>(`/admin/products/${product.id}/images/${img.id}`, { method: "PATCH", body: { sort_order: images[0].sort_order - 1 } }))}>
                    <Star className="inline size-3" /> Main
                  </button>
                ) : <span />}
                <button type="button" className="text-muted hover:text-danger" aria-label={`Delete photo ${i + 1}`}
                  onClick={() => window.confirm("Delete this photo?") && run(() => api<Product>(`/admin/products/${product.id}/images/${img.id}`, { method: "DELETE" }))}>
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={upload} className="space-y-2">
        <input name="file" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Photo file" className="block w-full text-sm file:mr-3 file:border-0 file:bg-sand file:px-3 file:py-2" />
        <input name="alt" maxLength={200} placeholder="Describe the photo (for screen readers)" aria-label="Photo description" className="field py-2 text-sm" />
        <button type="submit" className="btn-outline w-full py-2" disabled={busy}><Upload className="size-4" /> {busy ? "Uploading…" : "Upload photo"}</button>
      </form>
    </section>
  );
}

function Stock({ product, onChange, sizes }: { product: Product; onChange: (p: Product) => void; sizes: Size[] }) {
  const { data: colours } = useApi<Colour[]>("/admin/colours");
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [newVariant, setNewVariant] = useState({ size_id: "", colour_id: "", stock: "0" });

  async function saveVariant(v: Variant, body: { stock?: number; is_active?: boolean }) {
    setError("");
    setSaved("");
    try {
      const updated = await api<Variant>(`/admin/variants/${v.id}`, { method: "PATCH", body });
      const variants = product.variants.map((x) => (x.id === v.id ? updated : x));
      onChange({ ...product, variants, stock: variants.filter((x) => x.is_active).reduce((s, x) => s + x.stock, 0) });
      setEdits((prev) => {
        const next = { ...prev };
        delete next[v.id];
        return next;
      });
      setSaved(`${v.size} updated.`);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function addVariant(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      onChange(await api<Product>(`/admin/products/${product.id}/variants`, {
        method: "POST",
        body: { size_id: Number(newVariant.size_id), colour_id: newVariant.colour_id ? Number(newVariant.colour_id) : null, stock: Number(newVariant.stock) || 0 },
      }));
      setNewVariant({ size_id: "", colour_id: "", stock: "0" });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <section className="bg-white p-5" aria-labelledby="stock-heading">
      <h2 id="stock-heading" className="mb-1 font-sans text-base font-semibold">Sizes & stock</h2>
      <p className="mb-3 text-xs text-muted">Stock goes down when an order is paid and back up if it is cancelled. Every change is logged.</p>
      <Notice message={error} />
      {saved && <p role="status" className="mb-2 text-xs text-forest">{saved}</p>}
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted"><tr><th className="py-1 font-medium">Size</th><th className="py-1 font-medium">In stock</th><th className="py-1 font-medium">On sale</th></tr></thead>
        <tbody>
          {product.variants.map((v) => {
            const edit = edits[v.id];
            return (
              <tr key={v.id} className="border-t border-stone">
                <td className="py-2">{v.size}{v.colour ? ` · ${v.colour}` : ""}</td>
                <td className="py-2">
                  <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (edit !== undefined) void saveVariant(v, { stock: Number(edit) }); }}>
                    <input type="number" min={0} max={100000} className="field w-20 py-1" aria-label={`Stock for ${v.size}`}
                      value={edit ?? v.stock} onChange={(e) => setEdits({ ...edits, [v.id]: e.target.value })} />
                    {edit !== undefined && Number(edit) !== v.stock && <button type="submit" className="text-xs font-semibold underline">Save</button>}
                    {v.stock === 0 && edit === undefined && <Pill value="failed" label="Sold out" />}
                  </form>
                </td>
                <td className="py-2">
                  <input type="checkbox" className="accent-terracotta" checked={v.is_active} aria-label={`Sell size ${v.size}`}
                    onChange={(e) => saveVariant(v, { is_active: e.target.checked })} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <form onSubmit={addVariant} className="mt-4 flex flex-wrap items-end gap-2 border-t border-stone pt-4">
        <label className="text-xs">
          <span className="label">Add size</span>
          <select className="field py-1.5" required value={newVariant.size_id} onChange={(e) => setNewVariant({ ...newVariant, size_id: e.target.value })}>
            <option value="">Size…</option>
            {sizes.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label className="text-xs">
          <span className="label">Colour</span>
          <select className="field py-1.5" value={newVariant.colour_id} onChange={(e) => setNewVariant({ ...newVariant, colour_id: e.target.value })}>
            <option value="">None</option>
            {colours?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="text-xs">
          <span className="label">Stock</span>
          <input type="number" min={0} className="field w-20 py-1.5" value={newVariant.stock} onChange={(e) => setNewVariant({ ...newVariant, stock: e.target.value })} />
        </label>
        <button type="submit" className="btn-outline py-1.5">Add</button>
      </form>
    </section>
  );
}
