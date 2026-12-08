import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BRAND_ASSETS } from "@/lib/constants/catalog";

/** White wash over the cover photo (0 = original colors, 0.15 = noticeably softer). */
const PHOTO_VEIL = 0.12;

/**
 * Full-viewport landing hero.
 * - Height = 100svh minus the 4rem (h-16) sticky navbar, so navbar + hero fill exactly one screen.
 * - The cover photo sits at the top at its natural 2034x773 ratio on large screens, and is
 *   cropped (object-cover) on smaller screens so it stays tall enough to read.
 * - A white gradient overlay fades the photo's marble base into the page background,
 *   where the heading, tagline and buttons sit.
 */
export function HeroSection() {
  return (
    <section
      aria-label="Miximize Marketing hero"
      className="relative flex h-[calc(100svh-4rem)] min-h-[560px] flex-col overflow-hidden bg-white"
    >
      {/* Cover photo + fade */}
      <div className="absolute inset-x-0 top-0 h-[50%] lg:h-auto lg:max-h-full lg:aspect-[2034/773]">
        <img
          src={BRAND_ASSETS.cover}
          alt="Miximize custom corporate giveaways: branded accessories, tote bags, apparel and gift sets"
          width={2034}
          height={773}
          fetchPriority="high"
          decoding="async"
          className="h-full w-full object-cover object-top"
        />
        {/* Light white wash so the photo's bright colors feel less loud */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ backgroundColor: `rgba(255,255,255,${PHOTO_VEIL})` }}
        />
        {/* The photos occupy roughly the top 58% of the image; the fade starts below them. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%]"
          style={{
            background:
              "linear-gradient(to bottom, rgba(255,255,255,0) 0%, rgba(255,255,255,0.12) 18%, rgba(255,255,255,0.4) 42%, rgba(255,255,255,0.72) 66%, rgba(255,255,255,0.93) 86%, #ffffff 100%)",
          }}
        />
      </div>

      {/* Phones/tablets: reserve the photo's height, then center the content in the space below it */}
      <div aria-hidden="true" className="h-[50%] shrink-0 lg:hidden" />

      {/* Content */}
      <div className="relative z-10 my-auto flex flex-col items-center px-4 py-6 text-center sm:px-6 lg:mb-0 lg:mt-auto lg:pb-[clamp(2rem,6svh,4.5rem)] lg:pt-0">
        <h1 className="type-brand text-neutral-900">
          <span
            className="block tracking-[0.08em] [font-size:clamp(2.75rem,13vw,3.5rem)] sm:[font-size:clamp(2.5rem,min(7.4vw,12.5svh),8rem)]"
            style={{ paddingLeft: "0.08em" /* balances trailing letter-spacing so the word is truly centered */ }}
          >
            MIXIMIZE
          </span>
          <span
            className="mt-1 block font-medium tracking-[0.3em] [font-size:clamp(1.125rem,5.6vw,1.5rem)] sm:mt-2 sm:[font-size:clamp(1.125rem,min(3.7vw,6.25svh),4rem)]"
            style={{ paddingLeft: "0.3em" }}
          >
            MARKETING
          </span>
        </h1>

        <p className="mt-3 font-sans text-base text-neutral-800 sm:mt-4 sm:text-lg lg:text-xl">
          Custom giveaways, made for your brand.
        </p>

        <div className="mt-6 flex w-full max-w-[26rem] gap-3 sm:mt-8 sm:w-auto sm:max-w-none">
          <Link
            href="/products/custom"
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap bg-neutral-900 px-3 text-[11px] tracking-[0.1em] text-white transition-colors hover:bg-neutral-800 type-label sm:flex-none sm:px-8 sm:text-xs sm:tracking-[0.14em]"
          >
            Request a Quote
            <ArrowRight className="hidden h-3.5 w-3.5 sm:inline" aria-hidden="true" />
          </Link>
          <Link
            href="/products"
            className="inline-flex h-12 flex-1 items-center justify-center whitespace-nowrap border border-neutral-300 bg-white/80 px-3 text-[11px] tracking-[0.1em] text-neutral-900 transition-colors hover:bg-neutral-100 type-label sm:flex-none sm:px-8 sm:text-xs sm:tracking-[0.14em]"
          >
            Browse Products
          </Link>
        </div>
      </div>
    </section>
  );
}