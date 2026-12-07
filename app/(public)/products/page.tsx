import React, { Suspense } from "react";
import { getProductsAction } from "@/lib/actions/products";
import { ProductsCatalogClient } from "@/components/products/ProductsCatalogClient";

export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const products = await getProductsAction();

  return (
    <Suspense
      fallback={
        <div className="container mx-auto px-4 py-20 text-center text-xs text-neutral-400">
          Loading products...
        </div>
      }
    >
      <ProductsCatalogClient initialProducts={products} />
    </Suspense>
  );
}
