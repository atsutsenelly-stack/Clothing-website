export type CategoryRef = { slug: string; name: string };
export type Category = CategoryRef & { id: number; parent_slug: string | null; children: Category[] };

export type ProductCard = {
  id: number; sku: string; slug: string; name: string; price_pesewas: number; compare_at_pesewas: number | null;
  category: CategoryRef; department: CategoryRef | null; image: string | null; thumbnail: string | null;
  in_stock: boolean; rating_average: number | null; rating_count: number;
};
export type Variant = { variant_id: number; size: string; size_label: string; colour: string | null; available: boolean; low_stock: boolean };
export type ProductDetail = ProductCard & { description: string; images: { url: string; alt: string }[]; variants: Variant[] };
export type ProductPage = { items: ProductCard[]; total: number; page: number; page_size: number; pages: number };

export type User = {
  id: number; email: string; first_name: string; last_name: string; phone: string | null;
  role: "customer" | "admin"; email_verified: boolean;
};
export type Address = {
  id: number; full_name: string; phone: string; line1: string; line2: string | null; city: string; region: string;
  digital_address: string | null; is_default: boolean;
};

export type QuoteLine = {
  variant_id: number; product_slug: string; name: string; size: string; image: string | null;
  unit_price_pesewas: number; quantity: number; line_total_pesewas: number; problem: string | null;
};
export type Quote = {
  lines: QuoteLine[]; subtotal_pesewas: number; discount_pesewas: number; delivery_fee_pesewas: number;
  total_pesewas: number; coupon_code: string | null; coupon_error: string | null; problems: string[]; ok: boolean;
};
/** /checkout/summary: the quote plus whether paying needs a confirmed email. */
export type CheckoutSummary = Quote & { email_verification_required?: boolean };

export type OrderStatus = "pending_payment" | "paid" | "processing" | "shipped" | "delivered" | "cancelled" | "refunded";
export type OrderSummary = { number: string; status: OrderStatus; payment_status: string; total_pesewas: number; item_count: number; created_at: string };
export type Order = OrderSummary & {
  subtotal_pesewas: number; discount_pesewas: number; delivery_fee_pesewas: number; tracking_number: string | null;
  ship_full_name: string; ship_phone: string; ship_line1: string; ship_city: string; ship_region: string;
  items: { product_name: string; size_label: string; image_url: string | null; quantity: number; line_total_pesewas: number }[];
  history: { status: OrderStatus; note: string | null; created_at: string }[];
};
export type CheckoutOut = { order_number: string; reference: string; authorization_url: string; total_pesewas: number };
export type PaymentStatus = { order_number: string; order_status: string; payment: "success" | "failed" | "abandoned" | "pending"; message: string };

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: "Awaiting payment", paid: "Paid", processing: "Processing", shipped: "Shipped",
  delivered: "Delivered", cancelled: "Cancelled", refunded: "Refunded",
};
