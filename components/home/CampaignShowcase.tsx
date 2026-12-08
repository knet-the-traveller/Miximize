"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, X } from "lucide-react";

interface CampaignShowcaseProps {
  ads: string[];
}

const SERVICE_HIGHLIGHTS = [
  "Customized Corporate Essentials",
  "Personalized Gifts & Merchandise",
  "High-Quality Printing",
  "Bulk Orders with Competitive Pricing",
];

// Order matches BRAND_ASSETS.ads. `category` must match a catalog category name.
const POSTER_CATEGORIES = [
  { label: "T-Shirts, Jackets & Polo", category: "Apparel" },
  { label: "Notebooks", category: "Stationery" },
  { label: "Ballpens", category: "Stationery" },
  { label: "Drinkwares", category: "Drinkware" },
  { label: "Ecobags, Canvas & Drawstring", category: "Bags" },
  { label: "Umbrellas", category: "Accessories" },
  { label: "Mugs", category: "Drinkware" },
  { label: "Hygiene Essentials", category: "Wellness" },
];

function categoryHref(idx: number) {
  const poster = POSTER_CATEGORIES[idx];
  return poster
    ? `/products?category=${encodeURIComponent(poster.category)}`
    : "/products";
}

export function CampaignShowcase({ ads }: CampaignShowcaseProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const touchStartX = useRef<number | null>(null);

  const go = (direction: 1 | -1) =>
    setActiveIndex((prev) =>
      prev === null ? null : (prev + direction + ads.length) % ads.length
    );

  useEffect(() => {
    if (activeIndex === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveIndex(null);
      } else if (e.key === "ArrowLeft") {
        setActiveIndex((prev) =>
          prev === null ? null : (prev - 1 + ads.length) % ads.length
        );
      } else if (e.key === "ArrowRight") {
        setActiveIndex((prev) =>
          prev === null ? null : (prev + 1) % ads.length
        );
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeIndex, ads.length]);

  const activePoster =
    activeIndex !== null ? POSTER_CATEGORIES[activeIndex] : undefined;

  return (
    <section id="campaigns" className="py-12 sm:py-16 bg-paper">
      <div className="container mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left Editorial Column */}
          <div className="lg:col-span-4 flex flex-col justify-between">
            <div>
              <h2 className="type-h2 sm:text-3xl text-neutral-900 mt-2">
                Elevate Your Brand with{" "}
                <span className="text-accent">Premium Corporate Giveaways</span>
              </h2>
              <p className="type-small text-neutral-600 mt-3">
                What we offer for conferences, onboarding kits, and events:
              </p>

              <ul className="mt-5 space-y-2.5">
                {SERVICE_HIGHLIGHTS.map((label) => (
                  <li key={label} className="flex items-center gap-3">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
                    <span className="type-small font-medium text-neutral-900">
                      {label}
                    </span>
                  </li>
                ))}
              </ul>

              <p className="type-small font-medium text-accent mt-6 pl-3 border-l-2 border-accent">
                Not sure what to give? Tap a category to see products →
              </p>
            </div>

            <div className="mt-6">
              <Link
                href="/products"
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-neutral-900 hover:bg-accent text-white type-label transition-colors"
              >
                Browse Catalog
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Right 8-Image Grid (4x2 on desktop): tap to preview, then shop the category */}
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
            {ads.map((adUrl, idx) => {
              const poster = POSTER_CATEGORIES[idx];
              return (
                <button
                  key={adUrl}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Preview ${poster?.label ?? `campaign ${idx + 1}`}`}
                  className="group relative block aspect-square overflow-hidden border border-neutral-200 hover:border-accent bg-white transition-colors p-0 cursor-pointer"
                >
                  <img
                    src={adUrl}
                    alt={poster?.label ?? `Miximize Marketing Campaign ${idx + 1}`}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <span className="absolute bottom-0 inset-x-0 flex items-center justify-between gap-1 bg-neutral-900/80 px-2.5 py-1.5 text-white type-label text-[11px] sm:text-xs">
                    <span className="truncate">{poster?.category ?? "Catalog"}</span>
                    <span className="shrink-0 inline-flex items-center gap-1">
                      <span className="hidden sm:inline">View</span>
                      <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Lightbox: preview the poster, then go to its category */}
      {activeIndex !== null && ads[activeIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activePoster?.label ?? "Campaign preview"}
          className="fixed inset-0 z-50 bg-neutral-900/85 flex items-center justify-center p-4"
          onClick={() => setActiveIndex(null)}
        >
          <div
            className="relative max-w-xl w-full flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null) return;
              const dx = e.changedTouches[0].clientX - touchStartX.current;
              touchStartX.current = null;
              if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
            }}
          >
            <button
              type="button"
              onClick={() => setActiveIndex(null)}
              aria-label="Close preview"
              className="absolute -top-11 right-0 w-9 h-9 bg-white text-neutral-900 border border-neutral-200 flex items-center justify-center hover:bg-accent hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Previous campaign"
              className="absolute left-2 sm:-left-14 top-[40%] -translate-y-1/2 w-10 h-10 bg-white text-neutral-900 border border-neutral-200 flex items-center justify-center hover:bg-accent hover:text-white hover:border-accent transition-colors z-10"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <img
              src={ads[activeIndex]}
              alt={activePoster?.label ?? `Miximize Marketing Campaign ${activeIndex + 1}`}
              className="max-h-[70vh] w-auto max-w-full object-contain border border-neutral-200 bg-white"
            />

            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Next campaign"
              className="absolute right-2 sm:-right-14 top-[40%] -translate-y-1/2 w-10 h-10 bg-white text-neutral-900 border border-neutral-200 flex items-center justify-center hover:bg-accent hover:text-white hover:border-accent transition-colors z-10"
            >
              <ChevronRight className="w-5 h-5" />
            </button>


            <p className="mt-3 type-label text-white/70" aria-live="polite">
              {activeIndex + 1} / {ads.length}
            </p>

            <Link
              href={categoryHref(activeIndex)}
              onClick={() => setActiveIndex(null)}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-accent hover:bg-accent-600 text-white type-label transition-colors"
            >
              Shop {activePoster?.category ?? "Catalog"}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}