"use client";

import { useEffect } from "react";

import { firstPaint } from "@/features/viewer/shared/view/analytics/pageOneUrl.ts";
import { hintFirstPaint } from "@/features/viewer/shared/view/flows/ssr/hintFirstPaint.ts";

type Pages = Array<{
  pageNumber: number;
  url?: string | undefined;
  file?: string | undefined;
}>;

/** Start first-paint network before the viewer chunk hydrates. */
export function PageOneWarm({
  pages,
  file,
  fileType,
}: {
  pages?: Pages | null | undefined;
  file?: string | null | undefined;
  fileType?: string | null | undefined;
}) {
  const paint = firstPaint({ pages, file, fileType });
  const url = paint?.url ?? null;
  const as = paint?.as ?? null;

  // React 19: hint the browser during render (SSR + client).
  if (url && as) {
    hintFirstPaint(url, as);
  }

  useEffect(() => {
    if (!url || !as) return;
    if (as === "fetch") {
      void fetch(url).catch(() => {
        // Best-effort HTTP cache warm; viewer fetch is the source of truth.
      });
      return;
    }
    const img = new Image();
    img.decoding = "async";
    try {
      img.fetchPriority = "high";
    } catch {
      // Older engines throw on fetchPriority
    }
    img.src = url;
  }, [url, as]);

  return null;
}
