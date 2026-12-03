"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { EmptyRow, Notice, PageHeader, Pagination, Pill, qs, SearchBox, Select, Table, useApi } from "@/components/admin/ui";
import { formatCedis } from "@/lib/format";

type Row = {
  id: number; sku: string; slug: string; name: string; category: string; price_pesewas: number; status: string;
  is_featured: boolean; is_bestseller: boolean; stock: number; thumbnail: string | null;
};
type Page = { items: Row[]; total: number; page: number; pages: number };
type Category = { id: number; name: string; parent_id: number | null };

export default function AdminProductsPage() {
  return (
    <Suspense>
      <Products />
    </Suspense>
  );
}

function Products() {
  const params = useSearchParams();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [stock, setStock] = useState(params.get("stock") ?? "");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, loading } = useApi<Page>(`/admin/products${qs({ q, status, stock, category_id: category, page })}`);
  const { data: categories } = useApi<Category[]>("/admin/categories");
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };

  return (
    <div>
      <PageHeader title="Products" description="Archived products are hidden from the shop but kept for past orders."
        actions={<Link href="/admin/products/new" className="btn-primary py-2"><Plus className="size-4" /> New product</Link>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onSearch={reset(setQ)} placeholder="Name or SKU" />
        <Select label="Status" value={status} onChange={reset(setStatus)} options={[["", "All"], ["active", "Active"], ["draft", "Draft"], ["archived", "Archived"]]} />
        <Select label="Stock" value={stock} onChange={reset(setStock)} options={[["", "Any"], ["low", "Low (1–5 left)"], ["out", "Sold out"]]} />
        <Select label="Category" value={category} onChange={reset(setCategory)}
          options={[["", "All"], ...(categories ?? []).map((c) => [String(c.id), c.parent_id ? `— ${c.name}` : c.name] as [string, string])]} />
      </div>
      <Notice message={error} />
      <Table busy={loading}>
        <thead>
          <tr><th className="w-16" /><th>Product</th><th>Category</th><th className="text-right">Price</th><th className="text-right">Stock</th><th>Status</th></tr>
        </thead>
        <tbody>
          {data?.items.length === 0 && <EmptyRow cols={6}>No products match.</EmptyRow>}
          {data?.items.map((p) => (
            <tr key={p.id} className="hover:bg-ivory">
              <td>
                <div className="w-10 bg-sand">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.thumbnail && <img src={p.thumbnail} alt="" className="aspect-[3/4] w-full object-cover" />}
                </div>
              </td>
              <td>
                <Link href={`/admin/products/${p.id}`} className="font-medium underline-offset-4 hover:underline">{p.name}</Link>
                <p className="text-xs text-muted">{p.sku}{p.is_featured ? " · Featured" : ""}{p.is_bestseller ? " · Best seller" : ""}</p>
              </td>
              <td className="text-ink-soft">{p.category}</td>
              <td className="text-right tabular-nums">{formatCedis(p.price_pesewas)}</td>
              <td className={`text-right tabular-nums ${p.stock === 0 ? "font-semibold text-danger" : p.stock <= 5 ? "font-semibold" : ""}`}>
                {p.stock === 0 ? "Sold out" : p.stock}
              </td>
              <td><Pill value={p.status} /></td>
            </tr>
          ))}
        </tbody>
      </Table>
      {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
    </div>
  );
}
