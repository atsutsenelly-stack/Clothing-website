export type CategoryRef = { slug: string; name: string };

export type Category = CategoryRef & {
  id: number;
  parent_slug: string | null;
  children: Category[];
};

export type ProductCard = {
  id: number;
  sku: string;
  slug: string;
  name: string;
  price_pesewas: number;
  compare_at_pesewas: number | null;
  category: CategoryRef;
  department: CategoryRef | null;
  image: string | null;
  thumbnail: string | null;
  in_stock: boolean;
  is_featured: boolean;
  is_bestseller: boolean;
  rating_average: number | null;
  rating_count: number;
  created_at: string;
};

export type Variant = {
  variant_id: number;
  size: string;
  size_label: string;
  colour: string | null;
  available: boolean;
  low_stock: boolean;
};

export type ProductDetail = ProductCard & {
  description: string;
  images: { url: string; alt: string }[];
  variants: Variant[];
};

export type ProductPage = {
  items: ProductCard[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
};

export type Promotion = {
  id: number;
  title: string;
  subtitle: string;
  image_url: string | null;
  link_url: string;
  cta_label: string;
  placement: string;
};

export type User = {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  role: "customer" | "admin";
  email_verified: boolean;
  marketing_opt_in: boolean;
  created_at: string;
};

export type Address = {
  id: number;
  full_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  region: string;
  digital_address: string | null;
  is_default: boolean;
};

export type ProductFilters = {
  q?: string;
  category?: string;
  min_price?: string;
  max_price?: string;
  size?: string;
  sort?: string;
  page?: string;
  in_stock?: string;
};

export type FieldError = { field: string | null; message: string };
