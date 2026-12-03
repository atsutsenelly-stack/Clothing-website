import type { Metadata } from "next";
import Link from "next/link";

import { StaticPage } from "@/components/content/StaticPage";

export const metadata: Metadata = { title: "Returns & refunds", description: "NellyShop's returns and refunds policy." };

export default function ReturnsPage() {
  return (
    <StaticPage eyebrow="Policies" title="Returns & refunds" updated="December 2026">
      <h2>Faulty, damaged or incorrect items</h2>
      <p>If an item arrives faulty, damaged or is not what you ordered, please <Link href="/contact" className="underline">contact us</Link> as soon as possible after delivery with your order number and photos of the item. We will arrange a replacement or a refund.</p>
      <h2>Change of mind</h2>
      <p>If you would like to return an item for another reason, contact us first. Items must be unworn, unwashed and in their original condition with any tags attached.</p>
      <h2>Refunds</h2>
      <p>Approved refunds are made to the original payment method through Paystack. The time it takes for the money to reach you depends on your bank or mobile money provider. Your order status will show as “Refunded” once processed.</p>
      <h2>Exchanges</h2>
      <p>Need a different size? Contact us and we will check availability for you.</p>
    </StaticPage>
  );
}
