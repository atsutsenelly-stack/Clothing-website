import type { Metadata } from "next";
import { Suspense } from "react";

import { PaymentResult } from "@/components/checkout/PaymentResult";

export const metadata: Metadata = { title: "Payment status", robots: { index: false } };

export default function PaymentCallbackPage() {
  return (
    <Suspense fallback={<div className="container-page min-h-[60vh] py-12" aria-busy="true" />}>
      <PaymentResult />
    </Suspense>
  );
}
