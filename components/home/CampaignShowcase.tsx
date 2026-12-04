"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, X } from "lucide-react";

interface CampaignShowcaseProps {
  ads: string[];
}

const SERVICE_HIGHLIGHTS = [
  "Customized Corporate Essentials",
  "Personalized Gifts & Merchandise",
  "High-Quality Printing & Engraving",
  "Bulk Orders with Competitive Pricing",
];

export function CampaignShowcase({ ads }: CampaignShowcaseProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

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

  return (
    <section id="campaigns" className="py-16 bg-white border-y border-neutral-200">
      <div className="container mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left Editorial Column */}
          <div className="lg:col-span-4 flex flex-col justify-between">
            <div>
              <h2 className="font-serif text-3xl sm:text-[2.1rem] leading-[1.12] font-normal text-neutral-900 tracking-tight mt-2">
                Elevate Your Brand with Premium Corporate Giveaways
              </h2>
              <p className="text-xs text-neutral-600 leading-relaxed mt-3">
                What we offer for conferences, onboarding kits, and nationwide brand activations:
              </p>

              <ul className="mt-5 space-y-2.5">
                {SERVICE_HIGHLIGHTS.map((label) => (
                  <li key={label} className="flex items-center gap-3">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
                    <span className="text-xs font-medium text-neutral-900">
                      {label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6">
              <Link
                href="/products"
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-neutral-900 hover:bg-neutral-800 text-white text-xs uppercase tracking-[0.16em] font-semibold transition-colors"
              >
                Browse Catalog
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Right 8-Image Grid (4x2 on desktop) */}
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {ads.map((adUrl, idx) => (
              <button
                key={adUrl}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Inspect campaign ${idx + 1}`}
                className="aspect-square overflow-hidden border border-neutral-200 hover:border-neutral-900 bg-white transition-colors cursor-zoom-in p-0"
              >
                <img
                  src={adUrl}
                  alt={`Miximize Marketing Campaign ${idx + 1}`}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Lightbox Modal */}
      {activeIndex !== null && ads[activeIndex] && (
        <div
          className="fixed inset-0 z-50 bg-neutral-900/85 flex items-center justify-center p-4"
          onClick={() => setActiveIndex(null)}
        >
          <div
            className="relative max-w-4xl flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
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
              onClick={() =>
                setActiveIndex((activeIndex - 1 + ads.length) % ads.length)
              }
              aria-label="Previous campaign"
              className="absolute left-2 sm:-left-12 top-1/2 -translate-y-1/2 w-9 h-9 bg-transparent border-0 text-white/80 hover:text-white flex items-center justify-center transition-colors"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <img
              src={ads[activeIndex]}
              alt={`Miximize Marketing Campaign ${activeIndex + 1}`}
              className="max-h-[85vh] max-w-[90vw] object-contain border border-neutral-200 bg-white"
            />

            <button
              type="button"
              onClick={() => setActiveIndex((activeIndex + 1) % ads.length)}
              aria-label="Next campaign"
              className="absolute right-2 sm:-right-12 top-1/2 -translate-y-1/2 w-9 h-9 bg-transparent border-0 text-white/80 hover:text-white flex items-center justify-center transition-colors"
            >
              <ChevronRight className="w-6 h-6" />
            </button>

            <div className="absolute -bottom-10 left-1/2 -translate-x-1/2 bg-neutral-900 text-white border border-neutral-700 px-3 py-1 text-[11px] uppercase tracking-[0.14em] font-semibold">
              {activeIndex + 1} / {ads.length}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
