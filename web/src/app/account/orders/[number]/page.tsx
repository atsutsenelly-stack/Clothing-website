import type { Metadata } from "next";
import { Suspense } from "react";

import { OrderDetail } from "@/components/account/OrderDetail";

export const metadata: Metadata = { title: "Order details", robots: { index: false } };

export default function OrderPage(props: PageProps<"/account/orders/[number]">) {
  return (
    <Suspense fallback={<div className="container-page min-h-[50vh] py-10" aria-busy="true" />}>
      <Order params={props.params} />
    </Suspense>
  );
}

async function Order({ params }: { params: PageProps<"/account/orders/[number]">["params"] }) {
  const { number } = await params;
  return <OrderDetail number={number} />;
}
