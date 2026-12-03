import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

// Phase 6 replaces this page with the full server-priced checkout and Paystack payment.
export default function CheckoutPage() {
  return (
    <div className="container-page flex min-h-[50vh] max-w-xl flex-col justify-center py-16 text-center">
      <h1 className="text-4xl font-semibold">Checkout</h1>
      <p className="mt-4 text-ink-soft">Online payment is being set up and will be available very soon.</p>
      <p className="mt-2 text-ink-soft">Your bag is saved on this device.</p>
      <Link href="/cart" className="btn-primary mx-auto mt-8">Back to bag</Link>
    </div>
  );
}
