import type { Metadata } from "next";
import Link from "next/link";

import { StaticPage } from "@/components/content/StaticPage";

export const metadata: Metadata = { title: "About us", description: "NellyShop brings affordable, stylish fashion for women, men and kids, including beautiful African prints." };

export default function AboutPage() {
  return (
    <StaticPage eyebrow="Our story" title="About NellyShop" intro="At NellyShop, we bring you the latest fashion for women, men and kids at affordable prices.">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/about-rack.webp" alt="A rail of colourful clothing" className="my-8 aspect-square w-full max-w-md object-cover" />
      <p>
        Our store provides stylish clothing, quality fabrics and trendy designs that make you look and feel confident. From casual
        outfits to elegant dresses and beautiful African prints, we carefully select pieces that match modern fashion while
        maintaining comfort and quality.
      </p>
      <h2>What we offer</h2>
      <ul>
        <li><strong>Trendy fashion</strong>: stylish outfits for women, men and kids, chosen to match the latest trends.</li>
        <li><strong>Affordable prices</strong>: we believe fashion should be accessible to everyone.</li>
        <li><strong>African prints</strong>: Ankara designs and traditional prints for every occasion.</li>
        <li><strong>Quality products</strong>: every piece selected for durability, comfort and style.</li>
      </ul>
      <p className="mt-8">
        Shop with us and discover fashion that fits your style. <Link href="/shop" className="font-semibold text-terracotta underline underline-offset-4">Browse the collection</Link>.
      </p>
    </StaticPage>
  );
}
