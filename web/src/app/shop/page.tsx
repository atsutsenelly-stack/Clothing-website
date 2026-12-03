import type { Metadata } from "next";
import { Suspense } from "react";

import { ShopSkeleton, ShopView } from "@/components/shop/ShopView";

export const metadata: Metadata = {
  title: "Shop all",
  description: "Browse NellyShop's women's, men's and kids' clothing and African prints. Prices in GH₵.",
};

export default function ShopPage(props: PageProps<"/shop">) {
  return (
    <Suspense fallback={<ShopSkeleton />}>
      <ShopContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function ShopContent({ searchParams }: { searchParams: PageProps<"/shop">["searchParams"] }) {
  return <ShopView searchParams={await searchParams} />;
}
