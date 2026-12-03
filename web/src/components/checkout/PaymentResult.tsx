"use client";

import { CheckCircle2, Clock, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "@/context/auth";
import { useStore } from "@/context/store";
import { api, ApiClientError } from "@/lib/client";

type Status = { order_number: string; order_status: string; payment_status: string; payment: "success" | "failed" | "abandoned" | "pending"; message: string };

const MAX_POLLS = 8;
const REF_RE = /^[A-Za-z0-9._-]{6,100}$/;

/**
 * Paystack sends the shopper back here. Arriving on this page proves nothing about the payment:
 * we ask our server, which verifies the transaction with Paystack (amount, currency, reference) itself.
 */
export function PaymentResult() {
  const params = useSearchParams();
  const router = useRouter();
  const { user, loading } = useAuth();
  const { reloadCart } = useStore();
  const reference = params.get("reference") ?? params.get("trxref") ?? "";
  const validRef = REF_RE.test(reference);
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState(validRef ? "" : "This payment link is not valid.");
  const [polls, setPolls] = useState(0);
  // Payments started in the mobile app come back here (?app=1); hand over to the app, which verifies.
  const fromApp = params.get("app") === "1";
  const appLink = `nellyshop://payment?reference=${encodeURIComponent(reference)}`;

  useEffect(() => {
    if (fromApp && validRef) window.location.href = appLink;
  }, [fromApp, validRef, appLink]);

  useEffect(() => {
    if (fromApp) return;
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(`/checkout/callback?reference=${reference}`)}`);
  }, [fromApp, loading, user, router, reference]);

  useEffect(() => {
    if (fromApp || !user || !validRef) return;
    let timer: number | undefined;
    let active = true;
    api<Status>(`/payments/verify/${encodeURIComponent(reference)}`)
      .then((s) => {
        if (!active) return;
        setStatus(s);
        if (s.payment === "success") void reloadCart().catch(() => {});
        if (s.payment === "pending" && polls < MAX_POLLS) timer = window.setTimeout(() => setPolls((n) => n + 1), 3000);
      })
      .catch((e) => active && setError(e instanceof ApiClientError ? e.message : "We couldn't check your payment. Please refresh."));
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reloadCart identity changes with the bag
  }, [fromApp, user, validRef, reference, polls]);

  if (fromApp && validRef) {
    return (
      <Panel icon={<Clock className="size-14 text-gold" />} title="Return to the NellyShop app">
        <p>We&apos;ll confirm your payment in the app.</p>
        <a href={appLink} className="btn-primary mt-8">Open the app</a>
      </Panel>
    );
  }
  if (error) {
    return (
      <Panel icon={<XCircle className="size-14 text-danger" />} title="We couldn't confirm this payment">
        <p>{error}</p>
        <Link href="/account?tab=orders" className="btn-primary mt-8">View my orders</Link>
      </Panel>
    );
  }
  if (!status) {
    return (
      <Panel icon={<Clock className="size-14 animate-pulse text-gold" />} title="Confirming your payment…">
        <p>Please don&apos;t close this page.</p>
      </Panel>
    );
  }
  const orderHref = `/account/orders/${status.order_number}`;
  if (status.payment === "success") {
    return (
      <Panel icon={<CheckCircle2 className="size-14 text-forest" />} title="Thank you for your order!">
        <p>{status.message}</p>
        <p className="mt-2">Order number <strong>{status.order_number}</strong>. A confirmation email is on its way.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={orderHref} className="btn-primary">View order</Link>
          <Link href="/shop" className="btn-outline">Continue shopping</Link>
        </div>
      </Panel>
    );
  }
  if (status.payment === "pending") {
    return (
      <Panel icon={<Clock className="size-14 text-gold" />} title="Payment pending">
        <p>{status.message}</p>
        {polls >= MAX_POLLS && <p className="mt-2">This is taking longer than usual. Your order page will update as soon as Paystack confirms.</p>}
        <Link href={orderHref} className="btn-outline mt-8">View order</Link>
      </Panel>
    );
  }
  return (
    <Panel icon={<XCircle className="size-14 text-danger" />} title="Payment not completed">
      <p>{status.message}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href={orderHref} className="btn-primary">Try again</Link>
        <Link href="/cart" className="btn-outline">Back to bag</Link>
      </div>
    </Panel>
  );
}

function Panel({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="container-page flex min-h-[60vh] max-w-xl flex-col items-center justify-center py-16 text-center" role="status" aria-live="polite">
      {icon}
      <h1 className="mt-6 text-4xl font-semibold">{title}</h1>
      <div className="mt-4 text-ink-soft">{children}</div>
    </div>
  );
}
