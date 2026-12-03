import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { RegisterForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };

export default function Page() {
  return (
    <>
      <h1 className="text-4xl font-semibold">Create your account</h1>
      <p className="mb-8 mt-2 text-ink-soft">Join NellyShop for faster checkout, order tracking and your wishlist.</p>
      <Suspense fallback={<div className="h-64 animate-pulse bg-stone/40" />}>
        <RegisterForm />
      </Suspense>
      <p className="mt-8 text-center text-sm">Already have an account? <Link href="/login" className="font-semibold underline underline-offset-4">Sign in</Link></p>
    </>
  );
}
