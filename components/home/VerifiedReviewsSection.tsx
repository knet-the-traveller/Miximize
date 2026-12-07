"use client";

import React, { useEffect, useRef, useState } from "react";
import { Star } from "lucide-react";
import { formatDate } from "@/lib/utils";
import type { PublicReviewsSummary } from "@/lib/reviews";

interface VerifiedReviewsSectionProps {
  summary: PublicReviewsSummary;
}

export function VerifiedReviewsSection({ summary }: VerifiedReviewsSectionProps) {
  const { reviews, totalCount, averageRating } = summary;
  const sectionRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [startScrollLeft, setStartScrollLeft] = useState(0);

  const duplicatedReviews = reviews.length > 0 ? [...reviews, ...reviews] : [];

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
      if (node) observer.unobserve(node);
    };
  }, []);

  useEffect(() => {
    if (!isVisible || reviews.length === 0) return;

    let animationFrameId: number;

    const scroll = () => {
      if (scrollRef.current && !isHovered && !isDragging) {
        scrollRef.current.scrollLeft += 0.75;

        if (scrollRef.current.scrollLeft >= scrollRef.current.scrollWidth / 2) {
          scrollRef.current.scrollLeft = 0;
        }
      }
      animationFrameId = requestAnimationFrame(scroll);
    };

    animationFrameId = requestAnimationFrame(scroll);

    return () => cancelAnimationFrame(animationFrameId);
  }, [isVisible, isHovered, isDragging, reviews.length]);

  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (scrollRef.current && isHovered) {
        e.preventDefault();
        scrollRef.current.scrollLeft += e.deltaY;

        if (scrollRef.current.scrollLeft >= scrollRef.current.scrollWidth / 2) {
          scrollRef.current.scrollLeft = 0;
        } else if (scrollRef.current.scrollLeft <= 0) {
          scrollRef.current.scrollLeft = scrollRef.current.scrollWidth / 2;
        }
      }
    };

    const node = scrollRef.current;
    if (node) {
      node.addEventListener("wheel", handleWheel, { passive: false });
    }

    return () => {
      if (node) node.removeEventListener("wheel", handleWheel);
    };
  }, [isHovered]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!scrollRef.current) return;
    setIsDragging(true);
    setStartX(e.pageX - scrollRef.current.offsetLeft);
    setStartScrollLeft(scrollRef.current.scrollLeft);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleMouseLeave = () => {
    setIsDragging(false);
    setIsHovered(false);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging || !scrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - scrollRef.current.offsetLeft;
    const walk = (x - startX) * 1.5;
    scrollRef.current.scrollLeft = startScrollLeft - walk;

    if (scrollRef.current.scrollLeft >= scrollRef.current.scrollWidth / 2) {
      scrollRef.current.scrollLeft = 0;
      setStartX(e.pageX - scrollRef.current.offsetLeft);
      setStartScrollLeft(0);
    } else if (scrollRef.current.scrollLeft <= 0) {
      scrollRef.current.scrollLeft = scrollRef.current.scrollWidth / 2;
      setStartX(e.pageX - scrollRef.current.offsetLeft);
      setStartScrollLeft(scrollRef.current.scrollWidth / 2);
    }
  };

  return (
    <section ref={sectionRef} className="py-16 bg-neutral-50 overflow-hidden">
      <div className="container mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 pb-4 border-b border-neutral-200">
          <div>
            <h2 className="font-serif text-3xl sm:text-4xl font-normal text-neutral-900 tracking-tight">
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
              <div className="text-xs text-neutral-700">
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
            <p className="text-xs text-neutral-500 max-w-md mx-auto">
              Reviews appear here automatically as corporate clients confirm delivery of their orders.
            </p>
          </div>
        </div>
      ) : (
        <div className="w-full relative">
          <div
            ref={scrollRef}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={handleMouseLeave}
            onMouseDown={handleMouseDown}
            onMouseUp={handleMouseUp}
            onMouseMove={handleMouseMove}
            className={`w-full overflow-x-hidden flex gap-6 px-4 sm:px-6 py-2 select-none ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
            style={{ scrollBehavior: "auto" }}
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
                      <p className="text-sm text-neutral-700 leading-relaxed">
                        &ldquo;{review.comment}&rdquo;
                      </p>
                    ) : (
                      <p className="text-xs text-neutral-500 italic">
                        Rated {review.rating}/5 stars upon delivery confirmation.
                      </p>
                    )}
                  </div>

                  <div className="pt-4 border-t border-neutral-100 flex items-end justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-neutral-900 truncate">
                        {review.customerLabel}
                        {review.company ? ` · ${review.company}` : ""}
                      </div>
                      <div className="text-[11px] text-neutral-500 truncate mt-0.5">
                        {review.productSummary}
                      </div>
                    </div>
                    <span className="text-[10px] text-neutral-400 whitespace-nowrap shrink-0">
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
