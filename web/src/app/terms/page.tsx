import type { Metadata } from "next";
import Link from "next/link";

import { StaticPage } from "@/components/content/StaticPage";

export const metadata: Metadata = { title: "Terms & conditions", description: "The terms that apply when you shop with NellyShop." };

export default function TermsPage() {
  return (
    <StaticPage eyebrow="Policies" title="Terms & conditions" updated="December 2026">
      <h2>About these terms</h2>
      <p>These terms apply when you use the NellyShop website and app and when you buy from us. By placing an order you agree to them.</p>
      <h2>Your account</h2>
      <p>Keep your password secret and tell us immediately if you think someone else has used your account. You must provide accurate information.</p>
      <h2>Prices and payment</h2>
      <p>Prices are shown in Ghana cedis (GH₵). The amount you pay is calculated by our system at checkout, including any delivery charge and discount, and confirmed before payment. Payments are processed by Paystack. An order is accepted once payment has been confirmed.</p>
      <h2>Availability</h2>
      <p>Products are subject to availability. If an item becomes unavailable after you have paid, we will contact you and offer a refund or alternative.</p>
      <h2>Delivery and returns</h2>
      <p>See our <Link href="/shipping" className="underline">shipping &amp; delivery</Link> and <Link href="/returns" className="underline">returns &amp; refunds</Link> policies.</p>
      <h2>Acceptable use</h2>
      <p>Do not misuse the site, attempt to access other people&apos;s accounts or data, or interfere with its security.</p>
      <h2>Changes</h2>
      <p>We may update these terms. The version published at the time of your order applies to that order.</p>
    </StaticPage>
  );
}
