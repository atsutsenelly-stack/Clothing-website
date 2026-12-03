import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { api } from "@/lib/api";
import type { Quote } from "@/lib/types";

import { useAuth } from "./auth";

/**
 * The bag lives on the server (one per account), so it is the same on the website and in the app.
 * Every response is a fresh server-priced quote — the app never calculates totals itself.
 */
type BagState = {
  quote: Quote | null;
  count: number;
  loading: boolean;
  reload: (coupon?: string) => Promise<void>;
  add: (variantId: number, quantity: number) => Promise<void>;
  setQuantity: (variantId: number, quantity: number) => Promise<void>;
  remove: (variantId: number) => Promise<void>;
};

const BagContext = createContext<BagState | null>(null);

export function BagProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async (coupon?: string) => {
    setLoading(true);
    try {
      setQuote(await api<Quote>(`/cart${coupon ? `?coupon_code=${encodeURIComponent(coupon)}` : ""}`));
    } finally {
      setLoading(false);
    }
  }, []);

  // Load the account bag on sign-in (state is set only in the async callback).
  useEffect(() => {
    if (!user) return;
    let active = true;
    api<Quote>("/cart").then((q) => active && setQuote(q)).catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  const add = useCallback(async (variantId: number, quantity: number) => {
    setQuote(await api<Quote>("/cart/items", { method: "POST", body: { variant_id: variantId, quantity } }));
  }, []);
  const setQuantity = useCallback(async (variantId: number, quantity: number) => {
    setQuote(await api<Quote>(`/cart/items/${variantId}`, { method: "PATCH", body: { quantity } }));
  }, []);
  const remove = useCallback(async (variantId: number) => {
    setQuote(await api<Quote>(`/cart/items/${variantId}`, { method: "DELETE" }));
  }, []);

  const visible = user ? quote : null; // signed out: no bag
  const count = visible?.lines.reduce((n, l) => n + l.quantity, 0) ?? 0;
  const value = useMemo(() => ({ quote: visible, count, loading, reload, add, setQuantity, remove }), [visible, count, loading, reload, add, setQuantity, remove]);
  return <BagContext.Provider value={value}>{children}</BagContext.Provider>;
}

export function useBag() {
  const ctx = useContext(BagContext);
  if (!ctx) throw new Error("useBag must be used inside <BagProvider>");
  return ctx;
}
