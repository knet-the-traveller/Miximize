import React from "react";
import { getProductByIdAction } from "@/lib/actions/products";
import { ProductDetailClient } from "@/components/products/ProductDetailClient";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id } = await params;
  const { edit } = await searchParams;
  const product = await getProductByIdAction(id);

  return <ProductDetailClient initialProduct={product} initialEditId={edit} />;
}
