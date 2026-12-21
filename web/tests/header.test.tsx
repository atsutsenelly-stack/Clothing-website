import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Header } from "@/components/layout/Header";
import { AuthProvider } from "@/context/auth";
import { StoreProvider } from "@/context/store";

const categories = [
  { id: 1, slug: "women", name: "Women", parent_slug: null, product_count: 30, children: [] },
  {
    id: 2, slug: "accessories", name: "Accessories", parent_slug: null, product_count: 1,
    children: [
      { id: 3, slug: "accessories-jewellery", name: "Jewellery", parent_slug: "accessories", product_count: 1, children: [] },
      { id: 4, slug: "accessories-bags", name: "Bags", parent_slug: "accessories", product_count: 0, children: [] },
    ],
  },
];

afterEach(() => vi.unstubAllGlobals());

describe("phone menu", () => {
  it("opens as a full-screen drawer outside the header, with stocked sections", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      String(url).includes("/categories")
        ? new Response(JSON.stringify(categories))
        : new Response(JSON.stringify({ detail: "Not signed in." }), { status: 401 })));
    render(
      <AuthProvider>
        <StoreProvider>
          <Header />
        </StoreProvider>
      </AuthProvider>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Open menu" }));
    const drawer = screen.getByRole("dialog", { name: "Menu" });
    // Inside the header, the header's backdrop blur would squash the drawer to the header's height.
    expect(drawer.parentElement).toBe(document.body);
    expect(drawer.closest("header")).toBeNull();
    const menu = within(drawer);
    expect(await menu.findByRole("link", { name: "Accessories" })).toBeInTheDocument();
    expect(menu.getByRole("link", { name: "Jewellery" })).toBeInTheDocument();
    expect(menu.queryByRole("link", { name: "Bags" })).not.toBeInTheDocument();
  });
});
