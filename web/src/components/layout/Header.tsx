"use client";

import { Heart, Menu, Search, ShoppingBag, User, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useAuth } from "@/context/auth";
import { useStore } from "@/context/store";
import { navigation } from "@/lib/site";
import { useStockedFilter } from "@/lib/stocked";

export function Header() {
  const stocked = useStockedFilter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-stone bg-ivory/95 backdrop-blur supports-[backdrop-filter]:bg-ivory/80">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-2 lg:hidden">
          <button
            type="button"
            className="-ml-2 p-2"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen(true)}
          >
            <Menu className="size-5" />
          </button>
        </div>

        <Link href="/" className="font-display text-2xl font-semibold tracking-wide sm:text-3xl" aria-label="Nellora home">
          Nell<span className="text-terracotta">ora</span>
        </Link>

        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-7 text-sm font-medium">
            {stocked(navigation).map((item) => (
              <li key={item.name} className="group relative">
                <Link href={item.href} className="py-5 transition-colors hover:text-terracotta">
                  {item.name}
                </Link>
                {stocked(item.children).length > 0 && (
                  <div className="invisible absolute left-1/2 top-full z-50 min-w-48 -translate-x-1/2 border border-stone bg-white py-3 opacity-0 shadow-lg transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                    <ul>
                      <li>
                        <Link href={item.href} className="block px-5 py-2 text-sm font-semibold hover:bg-sand">
                          Shop all {item.name}
                        </Link>
                      </li>
                      {stocked(item.children).map((child) => (
                        <li key={child.href}>
                          <Link href={child.href} className="block px-5 py-2 text-sm text-ink-soft hover:bg-sand hover:text-ink">
                            {child.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          <button type="button" className="p-2" aria-label="Search" onClick={() => setSearchOpen((v) => !v)}>
            <Search className="size-5" />
          </button>
          <AccountLink />
          <Link href="/wishlist" className="hidden p-2 sm:block" aria-label="Wishlist">
            <Heart className="size-5" />
          </Link>
          <BagLink />
        </div>
      </div>

      {searchOpen && <SearchBar onClose={() => setSearchOpen(false)} />}
      {menuOpen && <MobileMenu onClose={() => setMenuOpen(false)} />}
    </header>
  );
}

function BagLink() {
  const { cartCount, ready } = useStore();
  const count = ready ? cartCount : 0;
  return (
    <Link href="/cart" className="relative p-2" aria-label={`Shopping bag, ${count} item${count === 1 ? "" : "s"}`}>
      <ShoppingBag className="size-5" />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-terracotta px-1 text-[11px] font-semibold leading-5 text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}

function AccountLink() {
  const { user } = useAuth();
  return (
    <Link
      href={user ? "/account" : "/login"}
      className="flex items-center gap-1.5 p-2 text-sm"
      aria-label={user ? "My account" : "Sign in"}
    >
      <User className="size-5" />
      <span className="hidden max-w-24 truncate xl:inline">{user ? user.first_name : "Sign in"}</span>
    </Link>
  );
}

function SearchBar({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="animate-fade-in border-t border-stone bg-white">
      <form
        role="search"
        className="container-page flex items-center gap-3 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          const term = q.trim();
          router.push(term ? `/shop?q=${encodeURIComponent(term)}` : "/shop");
          onClose();
        }}
      >
        <Search className="size-5 text-muted" aria-hidden />
        <label htmlFor="site-search" className="sr-only">
          Search products
        </label>
        <input
          ref={inputRef}
          id="site-search"
          type="search"
          maxLength={80}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search dresses, suits, Ankara…"
          className="w-full bg-transparent py-2 text-lg outline-none placeholder:text-muted"
        />
        <button type="button" onClick={onClose} className="p-2" aria-label="Close search">
          <X className="size-5" />
        </button>
      </form>
    </div>
  );
}

function MobileMenu({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const stocked = useStockedFilter();
  useEffect(() => {
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  // Rendered into <body>: the header's backdrop blur makes it the containing block for `fixed`
  // children, which squashed the drawer to the header's 64px height on phones.
  return createPortal(
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
      <button type="button" className="absolute inset-0 animate-fade-in bg-ink/40" aria-label="Close menu" onClick={onClose} />
      {/* Any link inside closes the drawer (event delegation). */}
      <div
        id="mobile-menu"
        className="relative flex h-full w-80 max-w-[85%] flex-col overflow-y-auto bg-ivory shadow-xl"
        onClickCapture={(e) => {
          if ((e.target as HTMLElement).closest("a")) onClose();
        }}
      >
        <div className="flex h-16 items-center justify-between border-b border-stone px-4">
          <span className="font-display text-2xl font-semibold">
            Nell<span className="text-terracotta">ora</span>
          </span>
          <button type="button" onClick={onClose} className="p-2" aria-label="Close menu">
            <X className="size-5" />
          </button>
        </div>
        <nav aria-label="Mobile" className="flex-1 px-4 py-4">
          <ul className="space-y-1">
            {stocked(navigation).map((item) => (
              <li key={item.name}>
                <Link href={item.href} className="block py-2.5 text-lg font-display font-semibold">
                  {item.name}
                </Link>
                {stocked(item.children).length > 0 && (
                  <ul className="mb-2 ml-3 border-l border-stone pl-3">
                    {stocked(item.children).map((c) => (
                      <li key={c.href}>
                        <Link href={c.href} className="block py-1.5 text-sm text-ink-soft">
                          {c.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </nav>
        <div className="space-y-2 border-t border-stone px-4 py-4 text-sm">
          <Link href={user ? "/account" : "/login"} className="flex items-center gap-2 py-1.5">
            <User className="size-4" /> {user ? "My account" : "Sign in / Register"}
          </Link>
          <Link href="/wishlist" className="flex items-center gap-2 py-1.5">
            <Heart className="size-4" /> Wishlist
          </Link>
        </div>
      </div>
    </div>,
    document.body,
  );
}
