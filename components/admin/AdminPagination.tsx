"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PaginationState } from "@/hooks/use-pagination";

interface AdminPaginationProps {
  pagination: Pick<
    PaginationState<unknown>,
    "page" | "setPage" | "totalPages" | "totalItems" | "pageSize" | "firstIndex" | "lastIndex"
  >;
  /** Plural noun used in the count, e.g. "orders". Defaults to "records". */
  noun?: string;
  className?: string;
  /** Smaller buttons, stacked layout and icon-only Previous/Next, for narrow side panels. */
  compact?: boolean;
}

type PageToken = number | "gap-start" | "gap-end";

/** 1 … 4 5 6 … 12, collapsing long ranges so the bar never overflows on phones. */
function buildPageTokens(page: number, totalPages: number): PageToken[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const tokens: PageToken[] = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(totalPages - 1, page + 1);
  if (start > 2) tokens.push("gap-start");
  for (let p = start; p <= end; p++) tokens.push(p);
  if (end < totalPages - 1) tokens.push("gap-end");
  tokens.push(totalPages);
  return tokens;
}

const BASE_BUTTON =
  "inline-flex h-9 min-w-9 items-center justify-center border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-1";

/**
 * Shared pagination bar for every Admin Console record list.
 * Renders nothing when everything fits on one page.
 */
export function AdminPagination({
  pagination,
  noun = "records",
  className = "",
  compact = false,
}: AdminPaginationProps) {
  const { page, setPage, totalPages, totalItems, pageSize, firstIndex, lastIndex } = pagination;

  if (totalItems <= pageSize) return null;

  const tokens = buildPageTokens(page, totalPages);
  const onFirstPage = page <= 1;
  const onLastPage = page >= totalPages;
  const buttonBase = compact
    ? BASE_BUTTON.replace("h-9 min-w-9", "h-8 min-w-8").replace("px-2.5", "px-1.5")
    : BASE_BUTTON;
  const labelClass = compact ? "hidden" : "hidden sm:inline";

  return (
    <nav
      aria-label={`${noun} pagination`}
      className={`flex flex-col items-center gap-3 border-t border-neutral-200 px-3 py-3 ${
        compact ? "" : "sm:flex-row sm:justify-between sm:px-4"
      } ${className}`}
    >
      <p className="text-xs text-neutral-600" aria-live="polite">
        Showing{" "}
        <span className="font-semibold text-neutral-900">
          {firstIndex}–{lastIndex}
        </span>{" "}
        of <span className="font-semibold text-neutral-900">{totalItems}</span> {noun}
      </p>

      <div className={`flex max-w-full flex-wrap items-center justify-center ${compact ? "gap-1" : "gap-1.5"}`}>
        <button
          type="button"
          onClick={() => setPage(page - 1)}
          disabled={onFirstPage}
          aria-label="Previous page"
          className={`${buttonBase} gap-1 border-neutral-300 bg-white text-neutral-900 hover:border-neutral-900 disabled:cursor-not-allowed disabled:border-neutral-200 disabled:text-neutral-300 disabled:hover:border-neutral-200`}
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span className={labelClass}>Previous</span>
        </button>

        {tokens.map((token) =>
          typeof token === "number" ? (
            <button
              key={token}
              type="button"
              onClick={() => setPage(token)}
              aria-label={`Page ${token}`}
              aria-current={token === page ? "page" : undefined}
              className={`${buttonBase} tabular-nums ${
                token === page
                  ? "border-neutral-900 bg-neutral-900 text-white"
                  : "border-neutral-300 bg-white text-neutral-900 hover:border-neutral-900"
              }`}
            >
              {token}
            </button>
          ) : (
            <span
              key={token}
              aria-hidden="true"
              className="inline-flex h-9 w-5 items-center justify-center text-xs text-neutral-400"
            >
              …
            </span>
          )
        )}

        <button
          type="button"
          onClick={() => setPage(page + 1)}
          disabled={onLastPage}
          aria-label="Next page"
          className={`${buttonBase} gap-1 border-neutral-300 bg-white text-neutral-900 hover:border-neutral-900 disabled:cursor-not-allowed disabled:border-neutral-200 disabled:text-neutral-300 disabled:hover:border-neutral-200`}
        >
          <span className={labelClass}>Next</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
