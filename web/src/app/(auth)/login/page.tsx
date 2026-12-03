import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { LoginForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function Page() {
  return (
    <>
      <h1 className="text-4xl font-semibold">Welcome back</h1>
      <p className="mb-8 mt-2 text-ink-soft">Sign in to track orders, save addresses and check out faster.</p>
      <Suspense fallback={<div className="h-64 animate-pulse bg-stone/40" />}>
        <LoginForm />
      </Suspense>
      <p className="mt-8 text-center text-sm">New to NellyShop? <Link href="/register" className="font-semibold underline underline-offset-4">Create an account</Link></p>
    </>
  );
}
