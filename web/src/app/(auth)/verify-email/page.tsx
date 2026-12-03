import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { VerifyEmail } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Confirm email", robots: { index: false } };

export default function Page() {
  return (
    <>
      <h1 className="text-4xl font-semibold">Confirm your email</h1>
      <p className="mb-8 mt-2 text-ink-soft">Thanks for joining NellyShop.</p>
      <Suspense fallback={<div className="h-64 animate-pulse bg-stone/40" />}>
        <VerifyEmail />
      </Suspense>
      <p className="mt-8 text-center text-sm"><Link href="/" className="underline underline-offset-4">Back to the shop</Link></p>
    </>
  );
}
