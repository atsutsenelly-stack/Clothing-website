import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import CartPage from "@/app/cart/page";
import { linesFromQuote, StoreProvider } from "@/context/store";
import type { Quote } from "@/lib/types";

vi.mock("@/context/auth", () => ({ useAuth: () => ({ user: null, loading: false }) }));

const quote: Quote = {
  lines: [
    {
      variant_id: 161, product_slug: "gray-trousers-men-016", name: "Gray trousers", size: "S", colour: null, image: null,
      unit_price_pesewas: 7500, quantity: 2, line_total_pesewas: 15000, available: true, stock_ok: false,
      problem: "Only 1 left in this size.",
    },
  ],
  subtotal_pesewas: 15000, discount_pesewas: 0, delivery_fee_pesewas: 2000, total_pesewas: 17000,
  coupon_code: null, coupon_error: null, problems: [], ok: false,
};

afterEach(() => vi.unstubAllGlobals());

describe("linesFromQuote", () => {
  it("takes display prices from the server quote", () => {
    expect(linesFromQuote(quote)[0]).toMatchObject({ variant_id: 161, price_pesewas: 7500, quantity: 2 });
  });
});

describe("Cart page", () => {
  it("shows server totals, delivery and stock problems, and blocks checkout", async () => {
    // The guest's stored price (GH₵70) is stale; the server says GH₵75.
    localStorage.setItem(
      "ns_cart_v1",
      JSON.stringify([{ variant_id: 161, product_slug: "gray-trousers-men-016", name: "Gray trousers", size: "S", image: null, price_pesewas: 7000, quantity: 2 }]),
    );
    document.cookie = "ns_csrf=test-token";
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (url) =>
      new Response(JSON.stringify(url.endsWith("/cart/quote") ? quote : {}), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <StoreProvider>
        <CartPage />
      </StoreProvider>,
    );

    expect(await screen.findByText("Only 1 left in this size.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText("GH₵170.00")).toBeInTheDocument();
    expect(screen.getByText("GH₵20.00")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Proceed to checkout" })).toHaveAttribute("aria-disabled", "true");
    const [, init] = fetchMock.mock.calls.find(([u]) => u.endsWith("/cart/quote"))!;
    expect(JSON.parse(init!.body as string)).toEqual({ items: [{ variant_id: 161, quantity: 2 }], coupon_code: null });
  });
});
