"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

type RevealState = "idle" | "hidden" | "revealed" | "done";

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  /** Extra delay before the animation starts, in ms. */
  delay?: number;
}

const DURATION_MS = 800;
const OFFSET_PX = 56;
// Fast start, long soft landing: reads as a swipe up that settles.
const EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Fades and lifts a section into view the first time it scrolls into the viewport.
 *
 * - Server render and first paint are fully visible ("idle"), so a slow or failed
 *   hydration never leaves a blank page.
 * - After mount, only content that starts below the fold is hidden and observed.
 * - Skipped entirely when the visitor prefers reduced motion.
 * - Plays once. After it finishes, all inline styles are removed so no leftover
 *   transform can break `position: fixed` children (e.g. lightboxes).
 */
export function Reveal({ children, className, delay = 0 }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<RevealState>("idle");

  // Decide before paint whether this section should animate at all.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const supported = typeof IntersectionObserver !== "undefined";
    const startsBelowFold = el.getBoundingClientRect().top >= window.innerHeight;

    if (reducedMotion || !supported || !startsBelowFold) {
      setState("done");
      return;
    }
    setState("hidden");
  }, []);

  // Reveal once the section's top edge gets near the viewport.
  useEffect(() => {
    if (state !== "hidden") return;
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        // Also reveal if a fast scroll skipped past the section entirely.
        if (entry.isIntersecting || entry.boundingClientRect.top < 0) {
          setState("revealed");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [state]);

  // Clean up inline styles once the transition has finished.
  useEffect(() => {
    if (state !== "revealed") return;
    const timer = window.setTimeout(
      () => setState("done"),
      DURATION_MS + delay + 100
    );
    return () => window.clearTimeout(timer);
  }, [state, delay]);

  let style: React.CSSProperties | undefined;
  if (state === "hidden") {
    style = { opacity: 0, transform: `translateY(${OFFSET_PX}px)` };
  } else if (state === "revealed") {
    style = {
      opacity: 1,
      transform: "translateY(0)",
      transition: `opacity ${DURATION_MS}ms ease-out ${delay}ms, transform ${DURATION_MS}ms ${EASING} ${delay}ms`,
    };
  }

  return (
    <div ref={ref} className={className} style={style}>
      {children}
    </div>
  );
}
