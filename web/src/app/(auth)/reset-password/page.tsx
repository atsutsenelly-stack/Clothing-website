import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ResetPasswordForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Reset password", robots: { index: false } };

export default function Page() {
  return (
    <>
      <h1 className="text-4xl font-semibold">Choose a new password</h1>
      <p className="mb-8 mt-2 text-ink-soft">For your security, this will sign you out on all devices.</p>
      <Suspense fallback={<div className="h-64 animate-pulse bg-stone/40" />}>
        <ResetPasswordForm />
      </Suspense>
      <p className="mt-8 text-center text-sm"><Link href="/forgot-password" className="underline underline-offset-4">Request a new link</Link></p>
    </>
  );
}
