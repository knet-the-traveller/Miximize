"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, Pencil, Trash2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { ProductSvg } from "@/components/illustrations/ProductSvg";
import { ProductQuantityInput } from "@/components/products/ProductQuantityInput";
import { formatEventType, formatPHP } from "@/lib/utils";
import type { BasketItem } from "@/context/basket-context";

interface BasketItemsListProps {
  items: BasketItem[];
  onUpdateQuantity: (id: string, qty: number) => void;
  onRemoveItem: (id: string) => void;
  unavailableProductIds?: Set<string>;
}

export function BasketItemsList({
  items,
  onUpdateQuantity,
  onRemoveItem,
  unavailableProductIds,
}: BasketItemsListProps) {
  return (
    <div className="lg:col-span-7 space-y-4">
      <h2 className="text-sm font-bold text-neutral-900 uppercase tracking-wider">
        Selected Products ({items.length})
      </h2>

      <div className="space-y-4">
        {items.map((item) => {
          const isCustom = Boolean(item.isCustom || item.productId === "custom");
          const isUnavailable = !isCustom && Boolean(unavailableProductIds?.has(item.productId));
          const editHref = isCustom
            ? `/products/custom?edit=${encodeURIComponent(item.id)}`
            : `/products/${encodeURIComponent(item.productId)}?edit=${encodeURIComponent(item.id)}`;

          return (
          <div
            key={item.id}
            className={`relative border p-4 sm:p-5 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between ${
              isUnavailable
                ? "bg-red-50/40 border-destructive/40"
                : "bg-white border-neutral-200"
            }`}
          >
            {!isUnavailable && (
              <Link
                href={editHref}
                aria-label={`Edit ${item.productName}`}
                title="Edit product"
                className="absolute top-3 right-3 p-1.5 text-neutral-400 hover:text-neutral-900 transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
              </Link>
            )}
            <div className="flex items-start gap-3 sm:gap-4 min-w-0 w-full sm:w-auto">
              <div className="w-16 h-16 bg-neutral-100 border border-neutral-200 shrink-0 flex items-center justify-center overflow-hidden">
                <ProductSvg
                  productId={item.productId}
                  imageUrls={
                    item.logoImage?.url
                      ? [item.logoImage.url, ...(item.referenceImages || []).map((img) => img.url)]
                      : item.referenceImages?.length
                      ? item.referenceImages.map((img) => img.url)
                      : item.referenceUrls?.length
                      ? item.referenceUrls
                      : item.logoUrl
                      ? [item.logoUrl]
                      : undefined
                  }
                  className="w-full h-full"
                />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-sm text-neutral-900">{item.productName}</h3>
                  {(item.isCustom || item.productId === "custom") && (
                    <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 bg-amber-50 border border-accent text-accent">
                      Custom Item
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                  <span>
                    Color: <strong>{item.color}</strong>
                  </span>
                  {item.size && (
                    <span>
                      • Size: <strong>{item.size}</strong>
                    </span>
                  )}
                  <span>• {item.printMethod}</span>
                </div>
                <div className="text-[11px] text-neutral-500">
                  <span>Placement: {item.placement}</span>
                  <span className="mx-1.5">•</span>
                  <span className="font-medium text-neutral-700">
                    {formatEventType(item.eventType, item.eventTypeOther)}
                  </span>
                </div>
                {item.logoImage && (
                  <p className="text-[11px] text-neutral-500">
                    Logo attached
                    <span className="mx-1.5">•</span>
                    {item.designPreference === "custom"
                      ? `${item.referenceImages?.length || 0} design reference${
                          (item.referenceImages?.length || 0) === 1 ? "" : "s"
                        }`
                      : "Existing product design"}
                  </p>
                )}
                {item.designNotes && (
                  <p className="text-[11px] text-neutral-400 italic">
                    Notes: &quot;{item.designNotes}&quot;
                  </p>
                )}
                {isUnavailable && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-destructive pt-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    This product is no longer available. Please remove it to continue.
                  </p>
                )}
              </div>
            </div>

            {/* Quantity & Subtotal Controls */}
            <div className="flex flex-wrap sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2 border-t sm:border-t-0 pt-3 sm:pt-0 sm:pr-7">
              <div className="flex items-center gap-2">
                <Label htmlFor={`qty-${item.id}`} className="text-xs text-neutral-500">
                  Qty:
                </Label>
                <div className="w-20">
                  <ProductQuantityInput
                    id={`qty-${item.id}`}
                    value={item.quantity}
                    minQty={item.minQty || 1}
                    onChange={(qty) => onUpdateQuantity(item.id, qty)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
              <div className="text-right">
                {item.isCustom || item.productId === "custom" ? (
                  <>
                    <span className="text-xs font-extrabold text-accent block">
                      For Admin Quote
                    </span>
                    <span className="text-[10px] text-neutral-400">
                      Priced upon review
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-sm font-extrabold text-neutral-900 block">
                      {formatPHP(item.estimatedSubtotal)}
                    </span>
                    <span className="text-[10px] text-neutral-400">
                      ({formatPHP(item.estimatedUnitPrice)} / pc)
                    </span>
                  </>
                )}
              </div>
              <button
                onClick={() => onRemoveItem(item.id)}
                className="text-xs text-neutral-400 hover:text-destructive p-1"
                aria-label="Remove item"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          );
        })}
      </div>

      <Link
        href="/products"
        className="inline-flex items-center gap-1.5 text-xs text-primary font-semibold hover:underline pt-2"
      >
        + Add more giveaway products to this quote
      </Link>
    </div>
  );
}
