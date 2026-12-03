import type { Metadata } from "next";
import { Suspense } from "react";

import { ShopSkeleton, ShopView } from "@/components/shop/ShopView";
import { navigation } from "@/lib/site";

const names: Record<string, string> = Object.fromEntries(
  navigation.flatMap((n) => [[n.href.replace("/shop/", ""), n.name], ...n.children.map((c) => [c.href.replace("/shop/", ""), c.name])]),
);

export async function generateMetadata(props: PageProps<"/shop/[category]">): Promise<Metadata> {
  const { category } = await props.params;
  const name = names[category] ?? "Shop";
  return {
    title: name,
    description: `Shop ${name} at NellyShop. Quality fashion at affordable prices in Ghana cedis.`,
    alternates: { canonical: `/shop/${category}` },
  };
}

export default function CategoryPage(props: PageProps<"/shop/[category]">) {
  return (
    <Suspense fallback={<ShopSkeleton />}>
      <CategoryContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function CategoryContent(props: Pick<PageProps<"/shop/[category]">, "params" | "searchParams">) {
  const [{ category }, searchParams] = await Promise.all([props.params, props.searchParams]);
  return <ShopView categorySlug={category} searchParams={searchParams} />;
}
