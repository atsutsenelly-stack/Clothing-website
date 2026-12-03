import type { Metadata } from "next";
import { Suspense } from "react";

import { CheckoutForm } from "@/components/checkout/CheckoutForm";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="container-page min-h-[60vh] py-12" aria-busy="true" />}>
      <CheckoutForm />
    </Suspense>
  );
}
