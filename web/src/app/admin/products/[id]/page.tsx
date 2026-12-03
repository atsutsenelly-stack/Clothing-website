import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ProductEditor } from "@/components/admin/ProductEditor";

export default function EditProductPage(props: PageProps<"/admin/products/[id]">) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse bg-white" />}>
      <Editor params={props.params} />
    </Suspense>
  );
}

async function Editor({ params }: { params: PageProps<"/admin/products/[id]">["params"] }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  return <ProductEditor id={Number(id)} />;
}
