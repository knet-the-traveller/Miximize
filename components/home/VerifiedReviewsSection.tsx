"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { formatDate } from "@/lib/utils";
import type { PublicReviewsSummary } from "@/lib/reviews";
import { ReviewPhotoGallery } from "@/components/reviews/ReviewPhotoGallery";

interface VerifiedReviewsSectionProps {
  summary: PublicReviewsSummary;
}

const SCROLL_PX_PER_SEC = 45; // Matches 0.75px/frame at 60fps
const ARROW_ANIMATION_MS = 450;
const CARD_GAP_PX = 24; // gap-6

export function VerifiedReviewsSection({ summary }: VerifiedReviewsSectionProps) {
  const { reviews, totalCount, averageRating } = summary;
  const sectionRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const halfWidthRef = useRef<number>(0);
  const startXRef = useRef<number>(0);
  const startScrollLeftRef = useRef<number>(0);
  const arrowAnimRef = useRef<number | null>(null);

  const [isVisible, setIsVisible] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const duplicatedReviews = useMemo(
    () => (reviews.length > 0 ? [...reviews, ...reviews] : []),
    [reviews]
  );

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
      },
      { rootMargin: "100px 0px" }
    );

    const node = sectionRef.current;
    if (node) observer.observe(node);

    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    const measure = () => {
      halfWidthRef.current = node.scrollWidth / 2;
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [reviews.length]);

  useEffect(() => {
    if (!isVisible || isHovered || isDragging || reviews.length === 0) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let animationFrameId: number;
    let lastTime: number | null = null;

    const scroll = (now: number) => {
      const node = scrollRef.current;
      if (node) {
        if (lastTime !== null && arrowAnimRef.current === null) {
          const dt = Math.min(now - lastTime, 100) / 1000;
          const next = node.scrollLeft + SCROLL_PX_PER_SEC * dt;
          const halfWidth = halfWidthRef.current || node.scrollWidth / 2;
          node.scrollLeft = halfWidth > 0 && next >= halfWidth ? next - halfWidth : next;
        }
        lastTime = now;
      }
      animationFrameId = requestAnimationFrame(scroll);
    };

    animationFrameId = requestAnimationFrame(scroll);

    return () => cancelAnimationFrame(animationFrameId);
  }, [isVisible, isHovered, isDragging, reviews.length]);

  const cancelArrowAnimation = () => {
    if (arrowAnimRef.current !== null) {
      cancelAnimationFrame(arrowAnimRef.current);
      arrowAnimRef.current = null;
    }
  };

  useEffect(() => cancelArrowAnimation, []);

  /** Scrolls one card left (-1) or right (1) with a smooth, loop-safe animation. */
  const scrollByCard = (direction: -1 | 1) => {
    const node = scrollRef.current;
    if (!node) return;
    cancelArrowAnimation();

    const firstCard = node.querySelector("article");
    const step = (firstCard?.getBoundingClientRect().width ?? 320) + CARD_GAP_PX;
    const halfWidth = halfWidthRef.current || node.scrollWidth / 2;

    // The list is duplicated, so jumping by half its width is visually seamless.
    if (halfWidth > 0) {
      if (direction === -1 && node.scrollLeft - step < 0) node.scrollLeft += halfWidth;
      if (direction === 1 && node.scrollLeft + step >= halfWidth) node.scrollLeft -= halfWidth;
    }

    const from = node.scrollLeft;
    const to = from + direction * step;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      node.scrollLeft = to;
      return;
    }

    const startTime = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - startTime) / ARROW_ANIMATION_MS, 1);
      const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic
      node.scrollLeft = from + (to - from) * eased;
      arrowAnimRef.current = t < 1 ? requestAnimationFrame(tick) : null;
    };
    arrowAnimRef.current = requestAnimationFrame(tick);
  };

  // Pointer events cover both mouse dragging and touch swiping.
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const node = scrollRef.current;
    if (!node) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    cancelArrowAnimation();
    setIsDragging(true);
    startXRef.current = e.clientX;
    startScrollLeftRef.current = node.scrollLeft;
    node.setPointerCapture?.(e.pointerId);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(false);
    scrollRef.current?.releasePointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const node = scrollRef.current;
    if (!isDragging || !node) return;
    const multiplier = e.pointerType === "mouse" ? 1.5 : 1;
    const walk = (e.clientX - startXRef.current) * multiplier;
    const next = startScrollLeftRef.current - walk;
    const halfWidth = halfWidthRef.current || node.scrollWidth / 2;

    if (halfWidth > 0 && next >= halfWidth) {
      node.scrollLeft = next - halfWidth;
      startXRef.current = e.clientX;
      startScrollLeftRef.current = next - halfWidth;
    } else if (next <= 0 && halfWidth > 0) {
      node.scrollLeft = next + halfWidth;
      startXRef.current = e.clientX;
      startScrollLeftRef.current = next + halfWidth;
    } else {
      node.scrollLeft = next;
    }
  };

  return (
    <section ref={sectionRef} className="py-12 sm:py-16 bg-paper overflow-hidden">
      <div className="container mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 pb-4 border-b border-neutral-200">
          <div>
            <h2 className="type-h2 text-neutral-900">
              Customer Reviews &amp; Testimonials
            </h2>
          </div>

          {totalCount > 0 && (
            <div className="inline-flex items-center gap-3 self-start sm:self-auto">
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`w-4 h-4 ${
                      star <= Math.round(averageRating)
                        ? "fill-amber-400 text-amber-500"
                        : "text-neutral-300"
                    }`}
                  />
                ))}
              </div>
              <div className="type-small text-neutral-700">
                <strong className="font-bold text-neutral-900">{averageRating.toFixed(1)}</strong> / 5
                <span className="text-neutral-400 mx-1.5">·</span>
                <span>
                  {totalCount} verified {totalCount === 1 ? "order" : "orders"}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {reviews.length === 0 ? (
        <div className="container mx-auto px-4 sm:px-6">
          <div className="bg-white border border-neutral-200 p-8 sm:p-10 text-center space-y-2">
            <div className="inline-flex items-center gap-1 text-amber-500">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star key={star} className="w-4 h-4 fill-amber-400 text-amber-500" />
              ))}
            </div>
            <p className="text-sm font-semibold text-neutral-900">
              No verified customer reviews yet
            </p>
            <p className="type-small text-neutral-500 max-w-md mx-auto">
              Reviews appear here automatically as corporate clients confirm delivery of their orders.
            </p>
          </div>
        </div>
      ) : (
        <div
          className="w-full relative group/reviews"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          <button
            type="button"
            onClick={() => scrollByCard(-1)}
            aria-label="Previous reviews"
            className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-10 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-neutral-200 bg-white/95 text-neutral-800 shadow-md backdrop-blur transition hover:bg-neutral-900 hover:text-white hover:border-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
          >
            <ChevronLeft className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>
          <button
            type="button"
            onClick={() => scrollByCard(1)}
            aria-label="Next reviews"
            className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-10 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-neutral-200 bg-white/95 text-neutral-800 shadow-md backdrop-blur transition hover:bg-neutral-900 hover:text-white hover:border-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
          >
            <ChevronRight className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>

          <div
            ref={scrollRef}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onPointerMove={handlePointerMove}
            className={`w-full overflow-x-hidden flex gap-6 px-4 sm:px-6 py-2 select-none ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
            style={{ scrollBehavior: "auto", touchAction: "pan-y" }}
          >
            <div className="flex gap-6 items-stretch w-max pointer-events-none">
              {duplicatedReviews.map((review, index) => (
                <article
                  key={`${review.orderId}-${index}`}
                  className="w-[300px] sm:w-[360px] min-h-[260px] sm:min-h-[280px] shrink-0 bg-white border border-neutral-200 p-5 sm:p-6 flex flex-col justify-between gap-5 pointer-events-auto"
                >
                  <div className="space-y-3">
                    <div
                      className="flex items-center gap-0.5"
                      aria-label={`${review.rating} out of 5 stars`}
                    >
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-4 h-4 ${
                            star <= review.rating
                              ? "fill-amber-400 text-amber-500"
                              : "text-neutral-300"
                          }`}
                        />
                      ))}
                    </div>

                    {review.comment ? (
                      <p className="type-body text-neutral-700">
                        &ldquo;{review.comment}&rdquo;
                      </p>
                    ) : (
                      <p className="text-xs text-neutral-500 italic">
                        Rated {review.rating}/5 stars upon delivery confirmation.
                      </p>
                    )}

                    {Array.isArray(review.photos) && review.photos.length > 0 && (
                      <ReviewPhotoGallery photos={review.photos} size="sm" />
                    )}
                  </div>

                  <div className="pt-4 border-t border-neutral-100 flex items-end justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-neutral-900 truncate">
                        {review.customerLabel}
                        {review.company ? ` · ${review.company}` : ""}
                      </div>
                      <div className="type-meta text-neutral-500 truncate mt-0.5">
                        {review.productSummary}
                      </div>
                    </div>
                    <span className="type-meta text-neutral-400 whitespace-nowrap shrink-0">
                      {formatDate(review.submittedAt)}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}