import type { Metadata } from "next";
import Link from "next/link";

import { StaticPage } from "@/components/content/StaticPage";
import { deliverySummary } from "@/lib/site";

export const metadata: Metadata = { title: "Shipping & delivery", description: "How Nellora delivers orders within Ghana." };

export default function ShippingPage() {
  return (
    <StaticPage eyebrow="Policies" title="Shipping & delivery" updated="December 2026">
      <h2>Where we deliver</h2>
      <p>We deliver to addresses within Ghana. Please give a complete address, an active phone number and, if you have one, your GhanaPost GPS digital address so our rider can find you.</p>
      <h2>Delivery charges</h2>
      <p>{deliverySummary} The delivery charge for your order is shown clearly at checkout before you pay, and you will never be charged more than the total you confirm.</p>
      <h2>Processing and delivery times</h2>
      <p>Orders are prepared after payment has been confirmed. You will receive an email when your order is shipped, and you can follow its status in <Link href="/account" className="underline">My account</Link>. Delivery times vary by location; contact us if you need an item by a particular date.</p>
      <h2>Failed deliveries</h2>
      <p>If we cannot reach you on the phone number provided, we will try to contact you by email to rearrange delivery.</p>
      <h2>Questions</h2>
      <p>Please <Link href="/contact" className="underline">contact us</Link> with your order number.</p>
    </StaticPage>
  );
}
