/** Store-wide settings. Values marked "confirm" come from the legacy site and should be checked by the owner. */
export const site = {
  name: "Nellora",
  tagline: "Fashion for women, men and kids — made to be worn with confidence.",
  description:
    "Nellora brings stylish clothing, quality fabrics and beautiful African prints for women, men and kids at affordable prices. Shop online in Ghana.",
  // RENDER_EXTERNAL_URL is set by Render for each service; an explicit NEXT_PUBLIC_SITE_URL wins.
  url: (process.env.NEXT_PUBLIC_SITE_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000").replace(/\/$/, ""),
  // `||` so an empty setting falls back too.
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "nellora124@gmail.com",
  phone: "+233 53 678 0351",
  phoneHref: "tel:+233536780351",
  whatsappHref: "https://wa.me/233536780351",
  location: "Ghana",
  // Social links are only shown when configured (no invented accounts).
  social: {
    instagram: process.env.NEXT_PUBLIC_INSTAGRAM_URL ?? "",
    facebook: process.env.NEXT_PUBLIC_FACEBOOK_URL ?? "",
    tiktok: process.env.NEXT_PUBLIC_TIKTOK_URL ?? "",
  },
};

export const departments = [
  { slug: "women", name: "Women", image: "/images/tile-women.webp" },
  { slug: "men", name: "Men", image: "/images/tile-men.webp" },
  { slug: "kids", name: "Kids", image: "/images/tile-kids.webp" },
] as const;

export const SORT_OPTIONS = [
  { value: "newest", label: "Newest" },
  { value: "popular", label: "Popular" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "name", label: "Name A–Z" },
] as const;

/**
 * Delivery terms shown in the policy text. The amount actually charged comes from the backend
 * (DELIVERY_FEE_GHS, FREE_DELIVERY_THRESHOLD_GHS in backend/.env): change both together.
 */
export const delivery = { feeGhs: 25, freeFromGhs: 500 };
export const deliverySummary = `Delivery within Ghana is GH₵${delivery.feeGhs}, and free on orders of GH₵${delivery.freeFromGhs} or more.`;

export type SizeOption = { code: string; label: string };
export const ADULT_SIZES: SizeOption[] = ["XS", "S", "M", "L", "XL", "XXL"].map((s) => ({ code: s, label: s }));
export const KIDS_SIZES: SizeOption[] = [
  { code: "2-3Y", label: "2–3Y" },
  { code: "4-5Y", label: "4–5Y" },
  { code: "6-7Y", label: "6–7Y" },
  { code: "8-9Y", label: "8–9Y" },
  { code: "10-12Y", label: "10–12Y" },
];

/** Departments whose products have no sizes (they use "One size"), so the size filter is hidden. */
export const UNSIZED_DEPARTMENTS = ["accessories"];

/** Size filter choices: kids' sizes in Kids, adult sizes in Women/Men, none in Accessories, all when browsing everything. */
export function sizeOptionsFor(department: string | null): SizeOption[] {
  if (department === "kids") return KIDS_SIZES;
  if (department && UNSIZED_DEPARTMENTS.includes(department)) return [];
  if (department) return ADULT_SIZES;
  return [...ADULT_SIZES, ...KIDS_SIZES];
}
export const FILTER_KEYS = ["q", "min_price", "max_price", "size", "sort", "page", "in_stock"] as const;

export type NavLink = {
  name: string;
  href: string;
  /** Shown only once the catalogue has active products there (a new, still-empty section). */
  onlyWhenStocked?: string;
};
export type NavItem = NavLink & { children: NavLink[] };

/** Main navigation (mirrors the catalogue's departments and sub-categories). */
export const navigation: NavItem[] = [
  {
    name: "Women",
    href: "/shop/women",
    children: [
      { name: "Basic Tops", href: "/shop/women-basic-tops" },
      { name: "Dresses", href: "/shop/women-dresses" },
      { name: "African Prints", href: "/shop/women-african-prints" },
    ],
  },
  {
    name: "Men",
    href: "/shop/men",
    children: [
      { name: "Suits", href: "/shop/men-suits" },
      { name: "Trousers", href: "/shop/men-trousers" },
      { name: "Two-Piece Sets", href: "/shop/men-two-piece" },
    ],
  },
  {
    name: "Kids",
    href: "/shop/kids",
    children: [
      { name: "Girls", href: "/shop/kids-girls" },
      { name: "Boys", href: "/shop/kids-boys" },
    ],
  },
  {
    name: "Accessories",
    href: "/shop/accessories",
    onlyWhenStocked: "accessories",
    children: [
      { name: "Jewellery", href: "/shop/accessories-jewellery", onlyWhenStocked: "accessories-jewellery" },
      { name: "Bags", href: "/shop/accessories-bags", onlyWhenStocked: "accessories-bags" },
    ],
  },
  { name: "African Prints", href: "/shop/women-african-prints", children: [] },
  { name: "New In", href: "/shop?sort=newest", children: [] },
];

export const GHANA_REGIONS = [
  "Greater Accra", "Ashanti", "Central", "Eastern", "Western", "Western North", "Volta", "Oti",
  "Northern", "Savannah", "North East", "Upper East", "Upper West", "Bono", "Bono East", "Ahafo",
] as const;
