"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface AdminTableScrollContainerProps {
  children: React.ReactNode;
  ariaLabel?: string;
}

export function AdminTableScrollContainer({
  children,
  ariaLabel = "Scroll table horizontally",
}: AdminTableScrollContainerProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [maxScroll, setMaxScroll] = useState(0);

  const syncMetrics = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nextMax = Math.max(0, Math.ceil(el.scrollWidth - el.clientWidth));
    setMaxScroll(nextMax);
    setScrollLeft(Math.min(el.scrollLeft, nextMax));
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    syncMetrics();

    const resizeObserver = new ResizeObserver(() => {
      syncMetrics();
    });
    resizeObserver.observe(el);
    if (el.firstElementChild) {
      resizeObserver.observe(el.firstElementChild);
    }

    const mutationObserver = new MutationObserver(() => {
      syncMetrics();
    });
    mutationObserver.observe(el, {
      childList: true,
      subtree: true,
    });

    window.addEventListener("resize", syncMetrics);
    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener("resize", syncMetrics);
    };
  }, [syncMetrics]);

  const handleContainerScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setScrollLeft(el.scrollLeft);
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    const el = scrollRef.current;
    if (el) {
      el.scrollLeft = next;
    }
    setScrollLeft(next);
  };

  const scrollByStep = (delta: number) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: "smooth" });
  };

  const hasOverflow = maxScroll > 2;

  return (
    <div>
      {hasOverflow && (
        <div className="flex items-center gap-2.5 px-3 py-2 bg-neutral-50 border-b border-neutral-200">
          <span className="text-[11px] font-medium text-neutral-500 whitespace-nowrap select-none">
            Scroll table
          </span>
          <button
            type="button"
            onClick={() => scrollByStep(-240)}
            disabled={scrollLeft <= 0}
            aria-label="Scroll table left"
            className="h-6 w-6 inline-flex items-center justify-center rounded-sm border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={0}
            max={maxScroll}
            value={Math.min(scrollLeft, maxScroll)}
            onChange={handleSliderChange}
            aria-label={ariaLabel}
            className="flex-1 h-1.5 bg-neutral-200 rounded-lg appearance-none cursor-ew-resize accent-neutral-900"
          />
          <button
            type="button"
            onClick={() => scrollByStep(240)}
            disabled={scrollLeft >= maxScroll - 1}
            aria-label="Scroll table right"
            className="h-6 w-6 inline-flex items-center justify-center rounded-sm border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      <div
        ref={scrollRef}
        onScroll={handleContainerScroll}
        className="overflow-x-auto"
      >
        {children}
      </div>
    </div>
  );
}
