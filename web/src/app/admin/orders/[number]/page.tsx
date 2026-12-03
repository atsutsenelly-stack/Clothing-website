import { Suspense } from "react";

import { AdminOrderDetail } from "@/components/admin/AdminOrderDetail";

export default function AdminOrderPage(props: PageProps<"/admin/orders/[number]">) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse bg-white" />}>
      <Detail params={props.params} />
    </Suspense>
  );
}

async function Detail({ params }: { params: PageProps<"/admin/orders/[number]">["params"] }) {
  const { number } = await params;
  return <AdminOrderDetail number={number} />;
}
