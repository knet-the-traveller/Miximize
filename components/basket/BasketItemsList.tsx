"use client";

import React from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { ProductSvg } from "@/components/illustrations/ProductSvg";
import { ProductQuantityInput } from "@/components/products/ProductQuantityInput";
import { formatEventType, formatPHP } from "@/lib/utils";
import type { BasketItem } from "@/context/basket-context";

interface BasketItemsListProps {
  items: BasketItem[];
  onUpdateQuantity: (id: string, qty: number) => void;
  onRemoveItem: (id: string) => void;
}

export function BasketItemsList({
  items,
  onUpdateQuantity,
  onRemoveItem,
}: BasketItemsListProps) {
  return (
    <div className="lg:col-span-7 space-y-4">
      <h2 className="text-sm font-bold text-neutral-900 uppercase tracking-wider">
        Selected Products ({items.length})
      </h2>

      <div className="space-y-4">
        {items.map((item) => (
          <div
            key={item.id}
            className="bg-white border border-neutral-200 p-4 sm:p-5 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between"
          >
            <div className="flex items-start gap-3 sm:gap-4 min-w-0 w-full sm:w-auto">
              <div className="w-16 h-16 bg-neutral-100 border border-neutral-200 p-2 shrink-0 flex items-center justify-center overflow-hidden">
                <ProductSvg
                  productId={item.productId}
                  imageUrls={
                    item.isCustom || item.productId === "custom"
                      ? item.referenceUrls || (item.logoUrl ? [item.logoUrl] : [])
                      : undefined
                  }
                  className="w-12 h-12"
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
                {item.designNotes && (
                  <p className="text-[11px] text-neutral-400 italic">
                    Notes: &quot;{item.designNotes}&quot;
                  </p>
                )}
              </div>
            </div>

            {/* Quantity & Subtotal Controls */}
            <div className="flex flex-wrap sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2 border-t sm:border-t-0 pt-3 sm:pt-0">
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
        ))}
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
