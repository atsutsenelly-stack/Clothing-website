import type { Metadata } from "next";
import Link from "next/link";

import { StaticPage } from "@/components/content/StaticPage";
import { deliverySummary } from "@/lib/site";

export const metadata: Metadata = { title: "FAQ", description: "Answers to common questions about ordering, payment, delivery, sizing and returns at Nellora." };

const faqs: { id?: string; q: string; a: React.ReactNode }[] = [
  { q: "How do I place an order?", a: <>Choose your item and size, add it to your bag, then go to checkout. You will need a Nellora account so you can track your order.</> },
  { q: "Which payment methods do you accept?", a: <>Payments are processed securely by Paystack. Depending on what is enabled, you can pay with Mobile Money or a debit/credit card. Nellora never sees or stores your card details.</> },
  { q: "Is it safe to pay on Nellora?", a: <>Yes. Your payment is handled on Paystack&apos;s secure page, and we only mark an order as paid after confirming the payment directly with Paystack.</> },
  { id: "sizing", q: "How do I choose my size?", a: <>Adult clothing comes in sizes S to XXL, and kids&apos; clothing by age, from 2–3 years to 10–12 years (availability varies by item). If you are unsure, <Link href="/contact" className="underline">contact us</Link> with your measurements and we will help you choose.</> },
  { q: "How much is delivery and how long does it take?", a: <>{deliverySummary} The exact charge is shown at checkout before you pay. See our <Link href="/shipping" className="underline">shipping &amp; delivery policy</Link>.</> },
  { q: "Can I return or exchange an item?", a: <>Please read our <Link href="/returns" className="underline">returns &amp; refunds policy</Link> and contact us with your order number.</> },
  { q: "How do I track my order?", a: <>Sign in and open <Link href="/account" className="underline">My account → Orders</Link> to see the latest status of every order.</> },
  { q: "I forgot my password.", a: <>Use <Link href="/forgot-password" className="underline">Forgot password</Link> and we will email you a secure reset link.</> },
];

export default function FaqPage() {
  return (
    <StaticPage eyebrow="Help centre" title="Frequently asked questions">
      <div className="divide-y divide-stone border-y border-stone">
        {faqs.map((f) => (
          <details key={f.q} id={f.id} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
              {f.q}
              <span className="text-xl transition-transform group-open:rotate-45" aria-hidden>+</span>
            </summary>
            <p className="mt-3">{f.a}</p>
          </details>
        ))}
      </div>
    </StaticPage>
  );
}
