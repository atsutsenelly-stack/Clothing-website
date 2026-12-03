"use client";

import { Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { api, ApiClientError } from "@/lib/client";

/** Fetch an admin endpoint; refetches when `path` changes. Keeps the previous data while reloading. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!!path);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!path) return;
    let active = true;
    api<T>(path)
      .then((d) => {
        if (!active) return;
        setData(d);
        setError("");
      })
      .catch((e) => active && setError(errorMessage(e)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [path, tick]);

  const reload = useCallback(() => {
    setLoading(true);
    setTick((t) => t + 1);
  }, []);
  return { data, setData, error, loading, reload };
}

export function errorMessage(e: unknown, fallback = "Something went wrong. Please try again.") {
  if (e instanceof ApiClientError) {
    const fields = e.errors.filter((x) => x.message).map((x) => (x.field ? `${x.field}: ${x.message}` : x.message));
    return fields.length && e.status === 422 ? fields.join(" · ") : e.message;
  }
  return fallback;
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-soft">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Notice({ message, tone = "error" }: { message: string; tone?: "error" | "success" }) {
  if (!message) return null;
  return (
    <p role={tone === "error" ? "alert" : "status"}
      className={`mb-4 border px-4 py-2.5 text-sm ${tone === "error" ? "border-danger/30 bg-red-50 text-danger" : "border-forest/30 bg-emerald-50 text-forest"}`}>
      {message}
    </p>
  );
}

export function SearchBox({ value, onSearch, placeholder }: { value: string; onSearch: (q: string) => void; placeholder: string }) {
  return (
    <form
      role="search"
      className="relative w-full max-w-xs"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(String(new FormData(e.currentTarget).get("q") ?? "").trim());
      }}
    >
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input name="q" defaultValue={value} placeholder={placeholder} aria-label={placeholder} className="field py-2 pl-9 text-sm" maxLength={100} />
    </form>
  );
}

export function Select({ label, value, onChange, options }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted">{label}</span>
      <select className="field w-auto py-2 text-sm" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

export function Pagination({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-muted">
      <span>{total.toLocaleString()} result{total === 1 ? "" : "s"}</span>
      {pages > 1 && (
        <div className="flex items-center gap-3">
          <button type="button" className="btn-outline px-3 py-1.5" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button type="button" className="btn-outline px-3 py-1.5" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}

/** Wrapper for wide tables: scrolls horizontally on small screens. */
export function Table({ children, busy }: { children: React.ReactNode; busy?: boolean }) {
  return (
    <div className={`overflow-x-auto border border-stone bg-white transition-opacity ${busy ? "opacity-60" : ""}`}>
      <table className="w-full min-w-[640px] text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3 [&_th]:font-semibold [&_thead]:bg-sand [&_tr]:border-b [&_tr]:border-stone">
        {children}
      </table>
    </div>
  );
}

export function EmptyRow({ cols, children }: { cols: number; children: React.ReactNode }) {
  return (
    <tr>
      <td colSpan={cols} className="py-10 text-center text-muted">{children}</td>
    </tr>
  );
}

const PILL_TONES: Record<string, string> = {
  active: "bg-forest/15 text-forest", approved: "bg-forest/15 text-forest", success: "bg-forest/15 text-forest",
  paid: "bg-forest/15 text-forest", delivered: "bg-forest text-ivory", processing: "bg-forest/15 text-forest",
  shipped: "bg-forest/15 text-forest",
  draft: "bg-gold/25 text-ink", pending: "bg-gold/25 text-ink", pending_payment: "bg-gold/25 text-ink",
  initialized: "bg-gold/25 text-ink", unpaid: "bg-gold/25 text-ink",
  failed: "bg-red-50 text-danger", rejected: "bg-red-50 text-danger", abandoned: "bg-stone text-ink-soft",
  archived: "bg-stone text-ink-soft", cancelled: "bg-stone text-ink-soft", refunded: "bg-stone text-ink-soft",
  inactive: "bg-stone text-ink-soft",
};

export function Pill({ value, label }: { value: string; label?: string }) {
  return (
    <span className={`inline-block whitespace-nowrap px-2 py-0.5 text-xs font-semibold ${PILL_TONES[value] ?? "bg-stone text-ink"}`}>
      {label ?? value.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())}
    </span>
  );
}

/** GH₵ amount entry. The API works in pesewas; admins type cedis. */
export function toPesewas(cedis: string): number | null {
  const n = Number(cedis.replace(/[,\s]/g, ""));
  return Number.isFinite(n) && cedis.trim() !== "" ? Math.round(n * 100) : null;
}

export function toCedis(pesewas: number | null | undefined): string {
  return pesewas == null ? "" : (pesewas / 100).toFixed(2);
}

export function dateTime(iso: string | null) {
  return iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
}

/** Convert a datetime-local input value to ISO (UTC) and back. */
export function fromLocalInput(v: string): string | null {
  return v ? new Date(v).toISOString() : null;
}
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

/** Build a query string, dropping empty values. */
export function qs(params: Record<string, string | number | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}
