"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";

/**
 * Client-side bag, wishlist and recently-viewed lists (localStorage).
 * Prices stored here are for display only — the server re-prices everything at checkout.
 */
export type CartLine = {
  variant_id: number;
  product_slug: string;
  name: string;
  size: string;
  image: string | null;
  price_pesewas: number;
  quantity: number;
};

export type SavedProduct = {
  id: number;
  slug: string;
  name: string;
  price_pesewas: number;
  image: string | null;
  category: string;
};

export const MAX_QTY = 20;
const KEYS = { cart: "ns_cart_v1", wishlist: "ns_wishlist_v1", recent: "ns_recent_v1" } as const;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Validate untrusted localStorage content before using it. */
export function sanitizeCart(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (l): l is CartLine =>
        !!l &&
        Number.isInteger(l.variant_id) &&
        typeof l.name === "string" &&
        typeof l.product_slug === "string" &&
        Number.isInteger(l.price_pesewas) &&
        Number.isInteger(l.quantity),
    )
    .map((l) => ({ ...l, quantity: Math.min(MAX_QTY, Math.max(1, l.quantity)) }))
    .slice(0, 50);
}

type StoreState = {
  ready: boolean;
  cart: CartLine[];
  cartCount: number;
  cartSubtotal: number;
  addToCart: (line: Omit<CartLine, "quantity">, quantity?: number) => void;
  setQuantity: (variantId: number, quantity: number) => void;
  removeFromCart: (variantId: number) => void;
  clearCart: () => void;
  wishlist: SavedProduct[];
  isWishlisted: (productId: number) => boolean;
  toggleWishlist: (p: SavedProduct) => boolean;
  recent: SavedProduct[];
  addRecent: (p: SavedProduct) => void;
};

const StoreContext = createContext<StoreState | null>(null);

const subscribeNoop = () => () => {};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const ready = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [wishlist, setWishlist] = useState<SavedProduct[]>([]);
  const [recent, setRecent] = useState<SavedProduct[]>([]);

  // Load once on the client, and keep tabs in sync.
  useEffect(() => {
    const load = () => {
      setCart(sanitizeCart(read(KEYS.cart, [])));
      setWishlist(read<SavedProduct[]>(KEYS.wishlist, []).slice(0, 200));
      setRecent(read<SavedProduct[]>(KEYS.recent, []).slice(0, 12));
    };
    load();
    const onStorage = (e: StorageEvent) => {
      if (e.key && Object.values(KEYS).includes(e.key as (typeof KEYS)[keyof typeof KEYS])) load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const persist = useCallback(<T,>(key: string, setter: (v: T) => void, value: T) => {
    setter(value);
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage full or disabled: keep in memory */
    }
  }, []);

  const addToCart = useCallback(
    (line: Omit<CartLine, "quantity">, quantity = 1) => {
      setCart((prev) => {
        const existing = prev.find((l) => l.variant_id === line.variant_id);
        const next = existing
          ? prev.map((l) => (l.variant_id === line.variant_id ? { ...l, ...line, quantity: Math.min(MAX_QTY, l.quantity + quantity) } : l))
          : [...prev, { ...line, quantity: Math.min(MAX_QTY, quantity) }];
        localStorage.setItem(KEYS.cart, JSON.stringify(next));
        return next;
      });
    },
    [],
  );

  const setQuantity = useCallback((variantId: number, quantity: number) => {
    setCart((prev) => {
      const next =
        quantity <= 0
          ? prev.filter((l) => l.variant_id !== variantId)
          : prev.map((l) => (l.variant_id === variantId ? { ...l, quantity: Math.min(MAX_QTY, quantity) } : l));
      localStorage.setItem(KEYS.cart, JSON.stringify(next));
      return next;
    });
  }, []);

  const removeFromCart = useCallback((variantId: number) => setQuantity(variantId, 0), [setQuantity]);
  const clearCart = useCallback(() => persist(KEYS.cart, setCart, []), [persist]);

  const isWishlisted = useCallback((id: number) => wishlist.some((w) => w.id === id), [wishlist]);
  const toggleWishlist = useCallback(
    (p: SavedProduct) => {
      const exists = wishlist.some((w) => w.id === p.id);
      persist(KEYS.wishlist, setWishlist, exists ? wishlist.filter((w) => w.id !== p.id) : [p, ...wishlist]);
      return !exists;
    },
    [wishlist, persist],
  );

  const addRecent = useCallback((p: SavedProduct) => {
    setRecent((prev) => {
      const next = [p, ...prev.filter((r) => r.id !== p.id)].slice(0, 12);
      localStorage.setItem(KEYS.recent, JSON.stringify(next));
      return next;
    });
  }, []);

  const value = useMemo<StoreState>(
    () => ({
      ready,
      cart,
      cartCount: cart.reduce((n, l) => n + l.quantity, 0),
      cartSubtotal: cart.reduce((n, l) => n + l.quantity * l.price_pesewas, 0),
      addToCart,
      setQuantity,
      removeFromCart,
      clearCart,
      wishlist,
      isWishlisted,
      toggleWishlist,
      recent,
      addRecent,
    }),
    [ready, cart, addToCart, setQuantity, removeFromCart, clearCart, wishlist, isWishlisted, toggleWishlist, recent, addRecent],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreState {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <StoreProvider>");
  return ctx;
}
