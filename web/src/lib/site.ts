/** Store-wide settings. Values marked "confirm" come from the legacy site and should be checked by the owner. */
export const site = {
  name: "Nellora",
  tagline: "Fashion for women, men and kids — made to be worn with confidence.",
  description:
    "Nellora brings stylish clothing, quality fabrics and beautiful African prints for women, men and kids at affordable prices. Shop online in Ghana.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  // From the legacy site (confirm): two different addresses appeared there. `||` so an empty setting falls back too.
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "nellyshop@gmail.com",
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

export const SIZE_OPTIONS = ["XS", "S", "M", "L", "XL", "XXL"] as const;
export const FILTER_KEYS = ["q", "min_price", "max_price", "size", "sort", "page", "in_stock"] as const;

/** Main navigation (mirrors the catalogue's departments and sub-categories). */
export const navigation = [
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
  { name: "African Prints", href: "/shop/women-african-prints", children: [] },
  { name: "New In", href: "/shop?sort=newest", children: [] },
] as const;

export const GHANA_REGIONS = [
  "Greater Accra", "Ashanti", "Central", "Eastern", "Western", "Western North", "Volta", "Oti",
  "Northern", "Savannah", "North East", "Upper East", "Upper West", "Bono", "Bono East", "Ahafo",
] as const;
