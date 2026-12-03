import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { BarList, niceTicks, StatTile } from "@/components/admin/charts";
import { qs, toCedis, toPesewas } from "@/components/admin/ui";

const auth = vi.hoisted(() => ({ value: { user: null as null | { role: string }, loading: false } }));
vi.mock("@/context/auth", () => ({ useAuth: () => auth.value }));

describe("chart helpers", () => {
  it("produces clean axis ticks", () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(8700)).toEqual([0, 2500, 5000, 7500, 10000]);
    expect(niceTicks(123456)).toEqual([0, 50000, 100000, 150000]);
  });

  it("converts cedis and pesewas without float drift", () => {
    expect(toPesewas("70")).toBe(7000);
    expect(toPesewas("1,234.56")).toBe(123456);
    expect(toPesewas("0.29")).toBe(29);
    expect(toPesewas("abc")).toBeNull();
    expect(toPesewas("")).toBeNull();
    expect(toCedis(7050)).toBe("70.50");
  });

  it("builds query strings without empty values", () => {
    expect(qs({ q: "", status: "paid", page: 2, x: null })).toBe("?status=paid&page=2");
    expect(qs({ q: "" })).toBe("");
  });
});

describe("StatTile", () => {
  it("shows the change against the previous period with a direction", () => {
    render(<StatTile label="Revenue" value="GH₵1,200.00" current={1200} previous={1000} period="previous 30 days" />);
    expect(screen.getByText(/\+20%/)).toBeInTheDocument();
    expect(screen.getByText(/vs previous 30 days/)).toBeInTheDocument();
  });

  it("handles an empty previous period", () => {
    render(<StatTile label="Orders" value="3" current={3} previous={0} period="previous 7 days" />);
    expect(screen.getByText("New this period")).toBeInTheDocument();
  });
});

describe("BarList", () => {
  it("prints each value beside its bar and labels it for screen readers", () => {
    render(<BarList title="Best sellers" empty="none" items={[{ key: "a", label: "Gray trousers", value: 14000, display: "GH₵140.00", detail: "2 sold" }]} />);
    expect(screen.getByText("GH₵140.00")).toBeInTheDocument();
    expect(screen.getByLabelText("Gray trousers: GH₵140.00, 2 sold")).toBeInTheDocument();
  });

  it("shows an empty state instead of an empty chart", () => {
    render(<BarList title="Best sellers" empty="No paid orders in this period yet." items={[]} />);
    expect(screen.getByText("No paid orders in this period yet.")).toBeInTheDocument();
  });
});

describe("AdminShell", () => {
  it("does not render admin screens for customers", async () => {
    const { AdminShell } = await import("@/components/admin/AdminShell");
    auth.value = { user: { role: "customer" }, loading: false };
    render(<AdminShell><p>secret dashboard</p></AdminShell>);
    expect(screen.getByText("Administrators only")).toBeInTheDocument();
    expect(screen.queryByText("secret dashboard")).not.toBeInTheDocument();
  });

  it("renders for administrators", async () => {
    const { AdminShell } = await import("@/components/admin/AdminShell");
    auth.value = { user: { role: "admin" }, loading: false };
    render(<AdminShell><p>secret dashboard</p></AdminShell>);
    expect(screen.getByText("secret dashboard")).toBeInTheDocument();
  });
});
