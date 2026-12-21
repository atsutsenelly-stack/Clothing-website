import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

// Guest shopper: the store keeps the bag in localStorage.
vi.mock("@/context/auth", () => ({ useAuth: () => ({ user: null, loading: false }) }));

import { ProductPurchase } from "@/components/product/ProductPurchase";
import { StoreProvider, useStore } from "@/context/store";
import type { ProductDetail } from "@/lib/types";

const product: ProductDetail = {
  id: 16, sku: "men-016", slug: "gray-trousers-men-016", name: "Gray trousers", price_pesewas: 7000,
  compare_at_pesewas: null, category: { slug: "men-trousers", name: "Trousers" }, department: { slug: "men", name: "Men" },
  image: null, thumbnail: null, in_stock: true, is_featured: false, is_bestseller: false, rating_average: null,
  rating_count: 0, created_at: "2026-12-03T00:00:00Z", description: "", images: [],
  variants: [
    { variant_id: 161, size: "S", size_label: "S", colour: null, available: true, low_stock: false },
    { variant_id: 162, size: "M", size_label: "M", colour: null, available: true, low_stock: true },
    { variant_id: 163, size: "L", size_label: "L", colour: null, available: false, low_stock: false },
  ],
};

function CartProbe() {
  const { cart, cartCount, cartSubtotal } = useStore();
  return <output data-testid="cart">{`${cartCount}|${cartSubtotal}|${cart.map((l) => `${l.variant_id}x${l.quantity}`).join(",")}`}</output>;
}

function setup() {
  render(
    <StoreProvider>
      <ProductPurchase product={product} />
      <CartProbe />
    </StoreProvider>,
  );
  return userEvent.setup();
}

describe("ProductPurchase", () => {
  it("requires a size before adding to the bag", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Add to bag" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Please select a size.");
    expect(screen.getByTestId("cart")).toHaveTextContent("0|0|");
  });

  it("disables sold-out sizes and warns about low stock", async () => {
    const user = setup();
    const sizes = within(screen.getByRole("radiogroup"));
    expect(sizes.getByRole("radio", { name: "L" })).toBeDisabled();
    await user.click(sizes.getByRole("radio", { name: "M" }));
    expect(screen.getByText(/Only a few left/)).toBeInTheDocument();
  });

  it("adds the chosen size and quantity, merging repeat adds", async () => {
    const user = setup();
    await user.click(screen.getByRole("radio", { name: "S" }));
    await user.click(screen.getByRole("button", { name: "Increase quantity" }));
    await user.click(screen.getByRole("button", { name: "Add to bag" }));
    expect(await screen.findByText("2|14000|161x2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Added to bag|Add to bag/ }));
    expect(await screen.findByText("4|28000|161x4")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("ns_cart_v1")!)[0].quantity).toBe(4);
  });

  it("toggles the wishlist", async () => {
    const user = setup();
    const heart = screen.getByRole("button", { name: "Add to wishlist" });
    await user.click(heart);
    expect(await screen.findByRole("button", { name: "Remove from wishlist" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("ProductPurchase, one-size items", () => {
  const oneSize: ProductDetail = {
    ...product, id: 900, sku: "test-900", slug: "test-necklace-test-900", name: "Test necklace",
    category: { slug: "accessories-jewellery", name: "Jewellery" }, department: { slug: "accessories", name: "Accessories" },
    variants: [{ variant_id: 9001, size: "ONE", size_label: "One size", colour: null, available: true, low_stock: false }],
  };

  it("shows no size buttons and adds straight to the bag", async () => {
    render(
      <StoreProvider>
        <ProductPurchase product={oneSize} />
        <CartProbe />
      </StoreProvider>,
    );
    const user = userEvent.setup();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(screen.getByText("One size")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add to bag" }));
    expect(await screen.findByText("1|7000|9001x1")).toBeInTheDocument();
  });
});

describe("isPaystackUrl", () => {
  it("only allows Paystack's hosted checkout over HTTPS", async () => {
    const { isPaystackUrl } = await import("@/components/checkout/CheckoutForm");
    expect(isPaystackUrl("https://checkout.paystack.com/abc123")).toBe(true);
    expect(isPaystackUrl("http://checkout.paystack.com/abc123")).toBe(false);
    expect(isPaystackUrl("https://paystack.com.evil.example/abc")).toBe(false);
    expect(isPaystackUrl("https://evilpaystack.com/abc")).toBe(false);
    expect(isPaystackUrl("javascript:alert(1)")).toBe(false);
    expect(isPaystackUrl("not a url")).toBe(false);
  });
});
