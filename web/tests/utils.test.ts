import { describe, expect, it } from "vitest";

import { passwordProblem, safeNext } from "@/components/auth/forms";
import { departmentOf, nextQuery } from "@/components/shop/ShopFilters";
import { sanitizeCart } from "@/context/store";
import { cleanParams, formatCedis } from "@/lib/format";
import { sizeOptionsFor } from "@/lib/site";
import type { Category } from "@/lib/types";

describe("formatCedis", () => {
  it("formats pesewas as Ghana cedis", () => {
    expect(formatCedis(25000)).toBe("GH₵250.00");
    expect(formatCedis(3550)).toBe("GH₵35.50");
    expect(formatCedis(123456789)).toBe("GH₵1,234,567.89");
  });
});

describe("cleanParams", () => {
  it("keeps only allowed, non-empty keys and trims long values", () => {
    const out = cleanParams({ q: "dress", sort: "", evil: "x", page: ["2", "3"], size: "a".repeat(200) }, ["q", "sort", "page", "size"]);
    expect(out).toEqual({ q: "dress", page: "2", size: "a".repeat(80) });
  });
});

describe("safeNext (open-redirect protection)", () => {
  it.each([
    ["/account", "/account"],
    ["/checkout?step=2", "/checkout?step=2"],
    ["https://evil.example", "/account"],
    ["//evil.example", "/account"],
    [String.raw`/\evil.example`, "/account"], // browsers treat "/\" like "//"
    ["/evil.example", "/evil.example"], // a plain local path is allowed
    [null, "/account"],
  ])("%s -> %s", (input, expected) => expect(safeNext(input)).toBe(expected));
});

describe("passwordProblem mirrors the backend rules", () => {
  it("rejects short or letter-only passwords and accepts strong ones", () => {
    expect(passwordProblem("short1")).toMatch(/10 characters/);
    expect(passwordProblem("onlyletterspassword")).toMatch(/Mix/);
    expect(passwordProblem("Kente-weaver-42")).toBeNull();
  });
});

describe("nextQuery", () => {
  it("sets, removes and resets the page when filters change", () => {
    const cur = new URLSearchParams("q=dress&page=3&size=M");
    expect(nextQuery(cur, { size: "L" })).toBe("?q=dress&size=L");
    expect(nextQuery(cur, { q: null, size: null })).toBe("");
    expect(nextQuery(cur, { page: "4" })).toBe("?q=dress&page=4&size=M");
  });
});

describe("sanitizeCart (untrusted localStorage)", () => {
  it("drops malformed lines and clamps quantities", () => {
    const lines = sanitizeCart([
      { variant_id: 1, name: "A", product_slug: "a", price_pesewas: 100, quantity: 999, size: "M", image: null },
      { variant_id: "2", name: "B" },
      null,
      { variant_id: 3, name: "C", product_slug: "c", price_pesewas: 100, quantity: -5, size: "S", image: null },
    ]);
    expect(lines.map((l) => [l.variant_id, l.quantity])).toEqual([[1, 20], [3, 1]]);
    expect(sanitizeCart("not an array")).toEqual([]);
  });
});

describe("size filter choices", () => {
  const cat = (slug: string, parent: string | null, children: Category[] = []): Category =>
    ({ id: slug.length, slug, name: slug, parent_slug: parent, children });
  const tree = [
    cat("women", null, [cat("women-dresses", "women")]),
    cat("kids", null, [cat("kids-girls", "kids"), cat("kids-boys", "kids")]),
  ];
  const codes = (slug?: string) => sizeOptionsFor(departmentOf(tree, slug)).map((s) => s.code);

  it("shows kids' sizes in Kids and adult sizes elsewhere", () => {
    expect(codes("kids-boys")).toEqual(["2-3Y", "4-5Y", "6-7Y", "8-9Y", "10-12Y"]);
    expect(codes("kids")).toContain("10-12Y");
    expect(codes("women-dresses")).toEqual(["XS", "S", "M", "L", "XL", "XXL"]);
  });

  it("shows every size when browsing the whole shop", () => {
    expect(codes()).toHaveLength(11);
  });

  it("shows no size filter in Accessories (one-size items)", () => {
    const withAccessories = [...tree, cat("accessories", null, [cat("accessories-bags", "accessories")])];
    expect(sizeOptionsFor(departmentOf(withAccessories, "accessories-bags"))).toEqual([]);
  });
});
