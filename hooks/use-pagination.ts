import { useEffect, useMemo, useState } from "react";

export const ADMIN_PAGE_SIZE = 10;

interface UsePaginationOptions {
  /** Records per page. Defaults to 10. */
  pageSize?: number;
  /**
   * Any string that changes whenever the result set changes meaning (search text,
   * selected status filter, sort order). The list jumps back to page 1 when it changes.
   */
  resetKey?: string;
}

export interface PaginationState<T> {
  /** Current page, always clamped to a page that exists. */
  page: number;
  setPage: (page: number) => void;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  /** The records to render on the current page. */
  pageItems: T[];
  /** 1-based index of the first / last record on the page (0 when empty). */
  firstIndex: number;
  lastIndex: number;
}

/**
 * Splits an already searched, filtered and sorted list into pages.
 *
 * Pass the complete matching list, not a slice. The current page is clamped on every
 * render, so if records disappear (an order is archived, a filter shrinks the list) the
 * view moves to the nearest valid page instead of showing an empty one.
 */
export function usePagination<T>(
  items: T[],
  { pageSize = ADMIN_PAGE_SIZE, resetKey = "" }: UsePaginationOptions = {}
): PaginationState<T> {
  const [requestedPage, setRequestedPage] = useState(1);

  useEffect(() => {
    setRequestedPage(1);
  }, [resetKey]);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);

  const pageItems = useMemo(
    () => items.slice((page - 1) * pageSize, page * pageSize),
    [items, page, pageSize]
  );

  return {
    page,
    setPage: (next: number) => setRequestedPage(Math.min(Math.max(1, next), totalPages)),
    pageSize,
    totalItems,
    totalPages,
    pageItems,
    firstIndex: totalItems === 0 ? 0 : (page - 1) * pageSize + 1,
    lastIndex: Math.min(page * pageSize, totalItems),
  };
}
