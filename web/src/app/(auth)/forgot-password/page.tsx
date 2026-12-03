import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ForgotPasswordForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false } };

export default function Page() {
  return (
    <>
      <h1 className="text-4xl font-semibold">Forgot your password?</h1>
      <p className="mb-8 mt-2 text-ink-soft">Enter your email and we will send you a link to reset it.</p>
      <Suspense fallback={<div className="h-64 animate-pulse bg-stone/40" />}>
        <ForgotPasswordForm />
      </Suspense>
      <p className="mt-8 text-center text-sm"><Link href="/login" className="underline underline-offset-4">Back to sign in</Link></p>
    </>
  );
}
