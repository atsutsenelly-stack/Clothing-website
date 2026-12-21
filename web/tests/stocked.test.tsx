import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { navigation } from "@/lib/site";
import { useStockedFilter } from "@/lib/stocked";

function Menu() {
  const stocked = useStockedFilter();
  return (
    <ul>
      {stocked(navigation).map((item) => (
        <li key={item.name}>
          {item.name}: {stocked(item.children).map((c) => c.name).join(",")}
        </li>
      ))}
    </ul>
  );
}

const tree = (bags: number) => [
  { id: 1, slug: "women", name: "Women", parent_slug: null, product_count: 5, children: [] },
  {
    id: 2, slug: "accessories", name: "Accessories", parent_slug: null, product_count: bags,
    children: [
      { id: 3, slug: "accessories-jewellery", name: "Jewellery", parent_slug: "accessories", product_count: 0, children: [] },
      { id: 4, slug: "accessories-bags", name: "Bags", parent_slug: "accessories", product_count: bags, children: [] },
    ],
  },
];

afterEach(() => vi.unstubAllGlobals());

describe("menu sections that only show once stocked", () => {
  it("shows Accessories, with only its stocked sub-sections, once it has products", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(tree(2)))));
    render(<Menu />);
    // Hidden until the catalogue answers, so an empty section never flashes up.
    expect(screen.queryByText(/Accessories/)).not.toBeInTheDocument();
    expect(await screen.findByText("Accessories: Bags")).toBeInTheDocument();
    expect(screen.getByText(/^Women:/)).toBeInTheDocument();
  });
});
