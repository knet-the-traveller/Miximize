import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BRAND_ASSETS, coverPhoto } from "@/lib/constants/catalog";

/** White wash over the cover photo (0 = original colors, 0.15 = noticeably softer). */
const PHOTO_VEIL = 0.12;

/**
 * Landing hero.
 *
 * Desktop (lg, 1024px and up) - FINALIZED, do not change:
 * - Height = 100svh minus the 4rem (h-16) sticky navbar, so navbar + hero fill exactly one screen.
 * - The cover photo sits at the top at its natural 2034x773 ratio, absolutely positioned.
 * - A white gradient overlay fades the photo's marble base into the page background,
 *   where the heading, tagline and buttons sit at the bottom.
 *
 * Below lg the hero is a normal, naturally-sized block (it is NOT forced to one screen):
 * - Phones (< 640px): the photo is a full-width band cropped to 9:5 around its horizontal
 *   center, so the products stay large enough to read. The heading, tagline and stacked,
 *   full-width buttons sit directly underneath, and the next section peeks in below.
 * - Tablets (640-1023px): the photo is shown uncropped at its natural ratio, and the
 *   heading scales smoothly from the phone size up to the desktop size.
 */
export function HeroSection() {
  return (
    <section
      aria-label="Miximize Marketing hero"
      className="relative flex flex-col overflow-hidden bg-white lg:h-[calc(100svh-4rem)] lg:min-h-[560px]"
    >
      {/* Cover photo + fade (in normal flow below lg, absolutely positioned on desktop) */}
      <div className="relative aspect-[9/5] sm:aspect-[2034/773] lg:absolute lg:inset-x-0 lg:top-0 lg:h-auto lg:max-h-full">
        <picture className="block h-full w-full">
          {/* Phones get a smaller file; the photo is shown ~146vw wide because of the 9:5 crop. */}
          <source
            media="(max-width: 639px)"
            sizes="146vw"
            srcSet={`${coverPhoto(800)} 800w, ${coverPhoto(1200)} 1200w, ${coverPhoto(1700)} 1700w, ${coverPhoto(2034)} 2034w`}
          />
          <img
            src={BRAND_ASSETS.cover}
            alt="Miximize custom corporate giveaways: branded accessories, tote bags, apparel and gift sets"
            width={2034}
            height={773}
            fetchPriority="high"
            decoding="async"
            className="h-full w-full object-cover object-top"
          />
        </picture>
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

      {/* Content */}
      {/* Below lg the content is pulled up (-mt) into the photo's white fade so there is no dead gap. */}
      <div className="relative z-10 -mt-[6vw] flex flex-col items-center px-4 pb-12 pt-2 text-center sm:px-6 sm:pb-16 sm:pt-4 lg:mb-0 lg:mt-auto lg:pb-[clamp(2rem,6svh,4.5rem)] lg:pt-0">
        <h1 className="type-brand text-neutral-900">
          <span
            className="block tracking-[0.08em] [font-size:clamp(2.75rem,13vw,3.5rem)] sm:[font-size:calc(1.4375rem+5.16vw)] lg:[font-size:clamp(2.5rem,min(7.4vw,12.5svh),8rem)]"
            style={{ paddingLeft: "0.08em" /* balances trailing letter-spacing so the word is truly centered */ }}
          >
            MIXIMIZE
          </span>
          <span
            className="mt-1 block font-medium tracking-[0.3em] [font-size:clamp(1.125rem,5.6vw,1.5rem)] sm:mt-2 sm:[font-size:calc(0.05rem+3.62vw)] lg:[font-size:clamp(1.125rem,min(3.7vw,6.25svh),4rem)]"
            style={{ paddingLeft: "0.3em" }}
          >
            MARKETING
          </span>
        </h1>

        <p className="mt-3 max-w-[20rem] text-balance font-sans text-base text-neutral-800 sm:mt-4 sm:max-w-none sm:text-lg lg:text-xl">
          Custom giveaways, made for your brand.
        </p>

        {/* Phones: stacked, full-width buttons. sm and up: side by side at their natural width. */}
        <div className="mt-6 flex w-full max-w-[22rem] flex-col gap-3 sm:mt-8 sm:w-auto sm:max-w-none sm:flex-row">
          <Link
            href="/products/custom"
            className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap bg-neutral-900 px-8 text-xs tracking-[0.14em] text-white transition-colors hover:bg-accent type-label sm:w-auto sm:flex-none"
          >
            Request a Quote
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            href="/products"
            className="inline-flex h-12 w-full items-center justify-center whitespace-nowrap border border-neutral-300 bg-white/80 px-8 text-xs tracking-[0.14em] text-neutral-900 transition-colors hover:border-accent hover:text-accent type-label sm:w-auto sm:flex-none"
          >
            Browse Products
          </Link>
        </div>
      </div>
    </section>
  );
}