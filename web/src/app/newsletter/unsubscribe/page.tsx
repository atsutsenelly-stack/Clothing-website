"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { api } from "@/lib/client";

function Unsubscribe() {
  const token = useSearchParams().get("token") ?? "";
  const [done, setDone] = useState(false);
  return (
    <div className="container-page flex min-h-[50vh] max-w-lg flex-col justify-center py-16 text-center">
      <h1 className="text-4xl font-semibold">Newsletter</h1>
      {done ? (
        <p className="mt-4 text-ink-soft" role="status">You have been unsubscribed. Sorry to see you go!</p>
      ) : token ? (
        <>
          <p className="mt-4 text-ink-soft">Stop receiving NellyShop news and offers by email?</p>
          <button
            type="button"
            className="btn-primary mx-auto mt-6"
            onClick={async () => {
              await api("/newsletter/unsubscribe", { method: "POST", body: { token } }).catch(() => null);
              setDone(true);
            }}
          >
            Unsubscribe
          </button>
        </>
      ) : (
        <p className="mt-4 text-ink-soft">This unsubscribe link is incomplete.</p>
      )}
      <Link href="/" className="mt-8 text-sm underline underline-offset-4">Back to the shop</Link>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Unsubscribe />
    </Suspense>
  );
}
