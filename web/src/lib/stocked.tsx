"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { Category } from "@/lib/types";

import type { NavLink } from "./site";

let request: Promise<Set<string>> | null = null;

/** Slugs of categories that have products in the shop (one request per page load, shared). */
function loadStocked(): Promise<Set<string>> {
  request ??= fetch("/api/v1/categories", { headers: { Accept: "application/json" } })
    .then((res) => (res.ok ? (res.json() as Promise<Category[]>) : []))
    .then((tree) => {
      const slugs = new Set<string>();
      const walk = (cats: Category[]) => {
        for (const c of cats) {
          if ((c.product_count ?? 0) > 0) slugs.add(c.slug);
          walk(c.children);
        }
      };
      walk(tree);
      return slugs;
    })
    .catch(() => {
      request = null; // try again on the next use
      return new Set<string>();
    });
  return request;
}

/**
 * Filters links marked `onlyWhenStocked`: they stay hidden until the catalogue confirms that
 * section has products, so shoppers never land on an empty section.
 */
export function useStockedFilter(): <T extends NavLink>(links: readonly T[]) => T[] {
  const [stocked, setStocked] = useState<Set<string> | null>(null);
  useEffect(() => {
    let active = true;
    loadStocked().then((s) => active && setStocked(s));
    return () => {
      active = false;
    };
  }, []);
  return (links) => links.filter((l) => !l.onlyWhenStocked || (stocked?.has(l.onlyWhenStocked) ?? false));
}

/** List items for links that appear only once its section has products (for server components). */
export function StockedLinks({ links, className }: { links: NavLink[]; className?: string }) {
  const visible = useStockedFilter()(links);
  return visible.map((l) => (
    <li key={l.href}>
      <Link href={l.href} className={className}>
        {l.name}
      </Link>
    </li>
  ));
}
