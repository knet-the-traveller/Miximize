"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ProductSvg } from "@/components/illustrations/ProductSvg";

interface ProductImageGalleryProps {
  productId: string;
  imageUrls?: string[];
  colorHex: string;
  imageIndex: number;
  onChangeIndex: React.Dispatch<React.SetStateAction<number>>;
}

/** Mouse drags shorter than this (px) are treated as clicks, not swipes. */
const MOUSE_SWIPE_THRESHOLD = 40;

/**
 * Product photo carousel.
 * - Touch: native horizontal swipe (CSS scroll-snap), so it feels like any phone gallery.
 * - Mouse: click-and-drag, or the always-visible arrow buttons.
 * - Keyboard: focus the gallery and use the left / right arrow keys.
 * With one image or an illustration fallback it renders a single static picture.
 */
export function ProductImageGallery({
  productId,
  imageUrls,
  colorHex,
  imageIndex,
  onChangeIndex,
}: ProductImageGalleryProps) {
  const gallery: string[] = Array.isArray(imageUrls) ? imageUrls : [];
  const count = gallery.length;
  const hasMultiple = count > 1;

  const trackRef = useRef<HTMLDivElement | null>(null);
  const indexRef = useRef(imageIndex);
  const mouseStartX = useRef<number | null>(null);
  indexRef.current = imageIndex;

  const scrollToIndex = useCallback((target: number, smooth = true) => {
    const node = trackRef.current;
    if (!node) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    node.scrollTo({
      left: target * node.clientWidth,
      behavior: smooth && !reduceMotion ? "smooth" : "auto",
    });
  }, []);

  const goBy = useCallback(
    (direction: -1 | 1) => {
      if (count < 2) return;
      scrollToIndex((indexRef.current + direction + count) % count);
    },
    [count, scrollToIndex]
  );

  // Keep the counter in step with whatever the user swiped to.
  const handleScroll = () => {
    const node = trackRef.current;
    if (!node || node.clientWidth === 0) return;
    const next = Math.round(node.scrollLeft / node.clientWidth);
    if (next !== indexRef.current && next >= 0 && next < count) onChangeIndex(next);
  };

  // Re-align the current slide when the layout width changes (rotation, window resize).
  useEffect(() => {
    const node = trackRef.current;
    if (!node || !hasMultiple || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => scrollToIndex(indexRef.current, false));
    ro.observe(node);
    return () => ro.disconnect();
  }, [hasMultiple, scrollToIndex]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goBy(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goBy(1);
    }
  };

  // Touch swipes are handled natively by scroll-snap. A mouse can't scroll-drag, so emulate it.
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    mouseStartX.current = e.pointerType === "mouse" && e.button === 0 ? e.clientX : null;
  };
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = mouseStartX.current;
    mouseStartX.current = null;
    if (start === null) return;
    const dx = e.clientX - start;
    if (Math.abs(dx) >= MOUSE_SWIPE_THRESHOLD) goBy(dx < 0 ? 1 : -1);
  };

  const arrowClass =
    "absolute top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-neutral-200 bg-white/95 text-neutral-900 shadow-md transition hover:border-neutral-900 hover:bg-neutral-900 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2 sm:h-11 sm:w-11";

  if (!hasMultiple) {
    return (
      <div className="bg-white border border-neutral-200 aspect-square relative overflow-hidden">
        <ProductSvg
          productId={productId}
          colorHex={colorHex}
          imageIndex={0}
          imageUrls={gallery}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-roledescription="carousel"
      aria-label="Product photos"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="bg-white border border-neutral-200 aspect-square relative overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
    >
      <div
        ref={trackRef}
        onScroll={handleScroll}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => (mouseStartX.current = null)}
        className="no-scrollbar flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
      >
        {gallery.map((_, i) => (
          <div
            key={i}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            className="h-full w-full shrink-0 snap-center snap-always select-none [&_img]:pointer-events-none"
          >
            <ProductSvg
              productId={productId}
              colorHex={colorHex}
              imageIndex={i}
              imageUrls={gallery}
              className="w-full h-full object-cover"
            />
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => goBy(-1)}
        aria-label="Previous photo"
        className={`${arrowClass} left-3`}
      >
        <ChevronLeft className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => goBy(1)}
        aria-label="Next photo"
        className={`${arrowClass} right-3`}
      >
        <ChevronRight className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
      </button>

      <div
        aria-live="polite"
        className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 bg-neutral-900 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white"
      >
        {imageIndex + 1} / {count}
      </div>
    </div>
  );
}
