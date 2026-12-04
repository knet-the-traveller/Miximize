"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ProductSvg, PRODUCT_GALLERY_MAP } from "@/components/illustrations/ProductSvg";

interface ProductImageGalleryProps {
  productId: string;
  imageUrls?: string[];
  colorHex: string;
  imageIndex: number;
  onChangeIndex: React.Dispatch<React.SetStateAction<number>>;
}

export function ProductImageGallery({
  productId,
  imageUrls,
  colorHex,
  imageIndex,
  onChangeIndex,
}: ProductImageGalleryProps) {
  const customImages: string[] = Array.isArray(imageUrls) ? imageUrls : [];
  const gallery =
    customImages.length > 0 ? customImages : PRODUCT_GALLERY_MAP[productId] ?? [];
  const hasMultiple = gallery.length > 1;

  const handlePrev = () =>
    onChangeIndex((prev) => (prev - 1 + gallery.length) % gallery.length);
  const handleNext = () => onChangeIndex((prev) => (prev + 1) % gallery.length);

  return (
    <div className="bg-white border border-neutral-200 aspect-square relative group overflow-hidden">
      <ProductSvg
        productId={productId}
        colorHex={colorHex}
        imageIndex={imageIndex}
        imageUrls={customImages}
        className="w-full h-full object-cover"
      />
      {hasMultiple && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous design"
            className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 bg-transparent border-0 flex items-center justify-center text-neutral-900/75 hover:text-neutral-900 transition-colors"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next design"
            className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 bg-transparent border-0 flex items-center justify-center text-neutral-900/75 hover:text-neutral-900 transition-colors"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-neutral-900 text-white text-[10px] uppercase tracking-[0.14em] font-semibold px-3 py-1">
            <span>
              {imageIndex + 1} / {gallery.length}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
