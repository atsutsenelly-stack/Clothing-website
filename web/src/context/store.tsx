"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { useAuth } from "@/context/auth";
import { api } from "@/lib/client";
import type { ProductCard, Quote } from "@/lib/types";

/**
 * Bag, wishlist and recently-viewed.
 * - Guests: kept in localStorage.
 * - Signed-in customers: stored on the server (guest items are merged in at sign-in).
 * Prices here are for display only — the server re-prices everything (see /cart/quote and /checkout).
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

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or disabled */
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

function sanitizeSaved(value: unknown, max: number): SavedProduct[] {
  if (!Array.isArray(value)) return [];
  return value.filter((p): p is SavedProduct => !!p && Number.isInteger(p.id) && typeof p.slug === "string").slice(0, max);
}

export function linesFromQuote(q: Quote): CartLine[] {
  return q.lines.map((l) => ({
    variant_id: l.variant_id,
    product_slug: l.product_slug,
    name: l.name,
    size: l.size,
    image: l.image,
    price_pesewas: l.unit_price_pesewas,
    quantity: l.quantity,
  }));
}

export function savedFromCard(p: ProductCard): SavedProduct {
  return { id: p.id, slug: p.slug, name: p.name, price_pesewas: p.price_pesewas, image: p.thumbnail, category: p.category.name };
}

type StoreState = {
  ready: boolean;
  cart: CartLine[];
  cartCount: number;
  cartSubtotal: number;
  cartError: string;
  addToCart: (line: Omit<CartLine, "quantity">, quantity?: number) => Promise<void>;
  setQuantity: (variantId: number, quantity: number) => Promise<void>;
  removeFromCart: (variantId: number) => Promise<void>;
  /** Fetch a server-priced quote of the current bag (works for guests and customers). */
  getQuote: (couponCode?: string) => Promise<Quote>;
  reloadCart: () => Promise<void>;
  wishlist: SavedProduct[];
  isWishlisted: (productId: number) => boolean;
  toggleWishlist: (p: SavedProduct) => Promise<boolean>;
  recent: SavedProduct[];
  addRecent: (p: SavedProduct) => void;
};

const StoreContext = createContext<StoreState | null>(null);
const subscribeNoop = () => () => {};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [wishlist, setWishlist] = useState<SavedProduct[]>([]);
  const [recent, setRecent] = useState<SavedProduct[]>([]);
  const [synced, setSynced] = useState(false);
  const [cartError, setCartError] = useState("");
  const signedIn = !!user;
  const syncedFor = useRef<number | null>(null);

  // Guest data + recently viewed from localStorage.
  // (Read after mount, in a microtask, so server and first client render match.)
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setRecent(sanitizeSaved(read(KEYS.recent, []), 12));
      if (loading || signedIn) return;
      syncedFor.current = null;
      setCart(sanitizeCart(read(KEYS.cart, [])));
      setWishlist(sanitizeSaved(read(KEYS.wishlist, []), 200));
      setSynced(true);
    });
    return () => {
      active = false;
    };
  }, [loading, signedIn]);

  // On sign-in: merge the guest bag/wishlist into the account, then use the server copy.
  useEffect(() => {
    if (!user || syncedFor.current === user.id) return;
    syncedFor.current = user.id;
    const guestCart = sanitizeCart(read(KEYS.cart, []));
    const guestWish = sanitizeSaved(read(KEYS.wishlist, []), 200);
    (async () => {
      try {
        const q = guestCart.length
          ? await api<Quote>("/cart/merge", {
              method: "POST",
              body: { items: guestCart.map((l) => ({ variant_id: l.variant_id, quantity: l.quantity })) },
            })
          : await api<Quote>("/cart");
        setCart(linesFromQuote(q));
        const wl = guestWish.length
          ? await api<ProductCard[]>("/wishlist/merge", { method: "POST", body: guestWish.map((w) => w.id) })
          : await api<ProductCard[]>("/wishlist");
        setWishlist(wl.map(savedFromCard));
        localStorage.removeItem(KEYS.cart);
        localStorage.removeItem(KEYS.wishlist);
      } catch {
        setCartError("We couldn't load your saved bag. Please refresh the page.");
      } finally {
        setSynced(true);
      }
    })();
  }, [user]);

  // Keep guest tabs in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (signedIn) return;
      if (e.key === KEYS.cart) setCart(sanitizeCart(read(KEYS.cart, [])));
      if (e.key === KEYS.wishlist) setWishlist(sanitizeSaved(read(KEYS.wishlist, []), 200));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [signedIn]);

  const updateLocalCart = useCallback((fn: (prev: CartLine[]) => CartLine[]) => {
    setCart((prev) => {
      const next = fn(prev);
      write(KEYS.cart, next);
      return next;
    });
  }, []);

  const addToCart = useCallback(
    async (line: Omit<CartLine, "quantity">, quantity = 1) => {
      setCartError("");
      if (signedIn) {
        const q = await api<Quote>("/cart/items", { method: "POST", body: { variant_id: line.variant_id, quantity } });
        setCart(linesFromQuote(q));
        return;
      }
      updateLocalCart((prev) => {
        const existing = prev.find((l) => l.variant_id === line.variant_id);
        return existing
          ? prev.map((l) => (l.variant_id === line.variant_id ? { ...l, ...line, quantity: Math.min(MAX_QTY, l.quantity + quantity) } : l))
          : [...prev, { ...line, quantity: Math.min(MAX_QTY, quantity) }];
      });
    },
    [signedIn, updateLocalCart],
  );

  const setQuantity = useCallback(
    async (variantId: number, quantity: number) => {
      const qty = Math.min(MAX_QTY, Math.max(0, quantity));
      if (signedIn) {
        const q = await api<Quote>(`/cart/items/${variantId}`, { method: "PATCH", body: { quantity: qty } });
        setCart(linesFromQuote(q));
        return;
      }
      updateLocalCart((prev) =>
        qty === 0 ? prev.filter((l) => l.variant_id !== variantId) : prev.map((l) => (l.variant_id === variantId ? { ...l, quantity: qty } : l)),
      );
    },
    [signedIn, updateLocalCart],
  );

  const removeFromCart = useCallback(
    async (variantId: number) => {
      if (signedIn) {
        const q = await api<Quote>(`/cart/items/${variantId}`, { method: "DELETE" });
        setCart(linesFromQuote(q));
        return;
      }
      updateLocalCart((prev) => prev.filter((l) => l.variant_id !== variantId));
    },
    [signedIn, updateLocalCart],
  );

  const getQuote = useCallback(
    async (couponCode?: string) => {
      if (signedIn) {
        const qs = couponCode ? `?coupon_code=${encodeURIComponent(couponCode)}` : "";
        const q = await api<Quote>(`/cart${qs}`);
        setCart(linesFromQuote(q));
        return q;
      }
      const q = await api<Quote>("/cart/quote", {
        method: "POST",
        body: { items: cart.map((l) => ({ variant_id: l.variant_id, quantity: l.quantity })), coupon_code: couponCode || null },
      });
      // Refresh display prices/names from the server and drop items that no longer exist.
      updateLocalCart(() => linesFromQuote(q));
      return q;
    },
    [signedIn, cart, updateLocalCart],
  );

  const reloadCart = useCallback(async () => {
    if (signedIn) setCart(linesFromQuote(await api<Quote>("/cart")));
  }, [signedIn]);

  const isWishlisted = useCallback((id: number) => wishlist.some((w) => w.id === id), [wishlist]);

  const toggleWishlist = useCallback(
    async (p: SavedProduct) => {
      const exists = wishlist.some((w) => w.id === p.id);
      if (signedIn) {
        const cards = await api<ProductCard[]>(`/wishlist/${p.id}`, { method: exists ? "DELETE" : "POST" });
        setWishlist(cards.map(savedFromCard));
      } else {
        const next = exists ? wishlist.filter((w) => w.id !== p.id) : [p, ...wishlist];
        setWishlist(next);
        write(KEYS.wishlist, next);
      }
      return !exists;
    },
    [wishlist, signedIn],
  );

  const addRecent = useCallback((p: SavedProduct) => {
    setRecent((prev) => {
      const next = [p, ...prev.filter((r) => r.id !== p.id)].slice(0, 12);
      write(KEYS.recent, next);
      return next;
    });
  }, []);

  const value = useMemo<StoreState>(
    () => ({
      ready: hydrated && synced,
      cart,
      cartCount: cart.reduce((n, l) => n + l.quantity, 0),
      cartSubtotal: cart.reduce((n, l) => n + l.quantity * l.price_pesewas, 0),
      cartError,
      addToCart,
      setQuantity,
      removeFromCart,
      getQuote,
      reloadCart,
      wishlist,
      isWishlisted,
      toggleWishlist,
      recent,
      addRecent,
    }),
    [hydrated, synced, cart, cartError, addToCart, setQuantity, removeFromCart, getQuote, reloadCart, wishlist, isWishlisted, toggleWishlist, recent, addRecent],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreState {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <StoreProvider>");
  return ctx;
}
