"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { X, Minus, Plus, Trash2, Pencil } from "lucide-react";
import { useBasket } from "@/context/basket-context";
import { ProductSvg } from "@/components/illustrations/ProductSvg";
import { MAX_ORDER_QUANTITY } from "@/lib/constants/catalog";
import { formatPHP } from "@/lib/utils";

/**
 * Swiss-styled slide-over cart drawer anchored to the right edge of the viewport.
 */
export function CartDrawer() {
  const { items, isOpen, closeBasket, updateQuantity, removeItem, estimatedTotal } =
    useBasket();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeBasket();
    };
    window.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, closeBasket]);

  return (
    <div
      className={`fixed inset-0 z-[60] ${
        isOpen
          ? "pointer-events-auto opacity-100 transition-opacity duration-300"
          : "pointer-events-none opacity-0 transition-none"
      }`}
      aria-hidden={!isOpen}
    >
      {/* Backdrop */}
      <div
        onClick={closeBasket}
        className="absolute inset-0 bg-black/50 backdrop-blur-[1px]"
      />

      {/* Slide-over Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        className={`absolute right-0 top-0 h-full w-full max-w-[440px] bg-white text-neutral-900 border-l border-neutral-200 flex flex-col ${
          isOpen
            ? "translate-x-0 transition-transform duration-300 ease-out"
            : "translate-x-full transition-none"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-neutral-200">
          <div className="flex items-start gap-1">
            <h2 className="text-xl font-bold tracking-tight text-neutral-900">
              Your cart
            </h2>
            <sup className="text-xs font-semibold text-neutral-500 tabular-nums mt-1">
              {items.length}
            </sup>
          </div>
          <button
            type="button"
            onClick={closeBasket}
            aria-label="Close cart"
            className="p-1.5 text-neutral-500 hover:text-neutral-900 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
            <p className="text-3xl sm:text-4xl uppercase tracking-[-0.02em] leading-[1.02] text-neutral-900">
              <span className="block font-extrabold">IT&apos;S A LITTLE</span>
              <span className="block">
                <span className="font-light">EMPTY </span>
                <span className="font-extrabold">HERE</span>
              </span>
            </p>
            <p className="mt-3 text-xs text-neutral-500">
              Your cart is currently empty
            </p>
            <Link
              href="/products"
              onClick={closeBasket}
              className="mt-7 inline-flex items-center justify-center px-7 py-3 border border-neutral-900 text-[11px] uppercase tracking-[0.16em] font-semibold text-neutral-900 hover:bg-neutral-900 hover:text-white transition-colors"
            >
              Start Shopping
            </Link>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-6 divide-y divide-neutral-200">
              {items.map((item) => (
                <div key={item.id} className="py-5 flex gap-4">
                  {/* Thumbnail */}
                  <div className="w-20 h-20 bg-neutral-100 border border-neutral-200 shrink-0 flex items-center justify-center overflow-hidden">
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

                  {/* Details + Controls */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-xs font-bold uppercase tracking-[0.06em] text-neutral-900 line-clamp-2 leading-snug">
                          {item.productName}
                        </h3>
                        {item.isCustom || item.productId === "custom" ? (
                          <p className="text-[11px] font-semibold text-accent mt-0.5">
                            For Admin Quote
                          </p>
                        ) : (
                          <p className="text-xs text-neutral-600 mt-0.5 tabular-nums">
                            {formatPHP(item.estimatedUnitPrice)}
                            <span className="text-neutral-400"> / pc</span>
                          </p>
                        )}
                        <p className="text-[11px] text-neutral-500 mt-1 truncate">
                          {item.color}
                          {item.size ? ` · ${item.size}` : ""}
                          {` · ${item.printMethod}`}
                        </p>
                      </div>

                      <div className="flex items-start gap-2 shrink-0">
                        <span className="text-xs font-bold text-neutral-900 tabular-nums mt-0.5">
                          {item.isCustom || item.productId === "custom"
                            ? "TBD"
                            : formatPHP(item.estimatedSubtotal)}
                        </span>
                        <Link
                          href={
                            item.isCustom || item.productId === "custom"
                              ? `/products/custom?edit=${encodeURIComponent(item.id)}`
                              : `/products/${encodeURIComponent(item.productId)}?edit=${encodeURIComponent(item.id)}`
                          }
                          onClick={closeBasket}
                          aria-label={`Edit ${item.productName}`}
                          title="Edit product"
                          className="p-1 text-neutral-400 hover:text-neutral-900 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-3">
                      <div className="inline-flex items-center border border-neutral-300 bg-white h-8">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(
                              item.id,
                              Math.max(item.minQty || 1, item.quantity - 1)
                            )
                          }
                          aria-label="Decrease quantity"
                          className="w-8 h-full flex items-center justify-center text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 transition-colors"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-3 text-xs font-semibold text-neutral-900 tabular-nums min-w-[2.25rem] text-center">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(item.id, Math.min(MAX_ORDER_QUANTITY, item.quantity + 1))
                          }
                          aria-label="Increase quantity"
                          className="w-8 h-full flex items-center justify-center text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label="Remove item"
                        className="p-1.5 text-neutral-400 hover:text-destructive transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Pinned Footer */}
            <div className="border-t border-neutral-200 bg-white px-6 py-5">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-bold text-neutral-900">
                  Subtotal
                </span>
                <span className="text-base font-bold text-neutral-900 tabular-nums">
                  {items.some((i) => i.isCustom || i.productId === "custom")
                    ? estimatedTotal > 0
                      ? `${formatPHP(estimatedTotal)}+`
                      : "For Quote"
                    : `${formatPHP(estimatedTotal)} PHP`}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-neutral-500">
                Estimated wholesale total. Final quote confirmed upon review.
              </p>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <Link
                  href="/basket"
                  onClick={closeBasket}
                  className="h-11 inline-flex items-center justify-center border border-neutral-900 text-neutral-900 hover:bg-neutral-100 text-[11px] uppercase tracking-[0.14em] font-semibold transition-colors"
                >
                  View Cart
                </Link>
                <Link
                  href="/basket"
                  onClick={closeBasket}
                  className="h-11 inline-flex items-center justify-center bg-neutral-900 text-white hover:bg-accent text-[11px] uppercase tracking-[0.14em] font-semibold transition-colors"
                >
                  Request Quote
                </Link>
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
