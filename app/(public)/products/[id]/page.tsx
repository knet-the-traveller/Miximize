import React from "react";
import { getProductByIdAction } from "@/lib/actions/products";
import { ProductDetailClient } from "@/components/products/ProductDetailClient";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = await getProductByIdAction(id);

  return <ProductDetailClient initialProduct={product} />;
}
