"use client";

import { useEffect } from "react";

/** The URL follows the served page so a restored/hand-typed page cannot make the pager lie. */
export function useServedPage(
  servedPage: number | undefined,
  page: number,
  setPage: (page: number) => void | Promise<unknown>,
  isPlaceholderData = false,
): void {
  useEffect(() => {
    // Placeholder data is the previous page's answer, so its served page is not this request's:
    // correcting the url with it would undo the navigation before the fresh page arrives.
    if (isPlaceholderData) return;
    if (servedPage == null || servedPage === page) return;
    void setPage(servedPage);
  }, [servedPage, page, setPage, isPlaceholderData]);
}
