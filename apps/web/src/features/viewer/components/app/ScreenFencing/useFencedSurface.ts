"use client";

import * as React from "react";

import { useOptionalViewerSession } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";

interface FencedSurface {
  fenceRef: React.RefObject<HTMLDivElement | null>;
  fenceEnabled: boolean;
}

/** For viewers whose surface *is* the document plane, so their chrome stays
 *  outside the band. Mirrors `hasContent`: skeletons are never fenced. */
export function useFencedSurface(contentReady: boolean): FencedSurface {
  const fenceRef = React.useRef<HTMLDivElement | null>(null);
  const session = useOptionalViewerSession();

  return {
    fenceRef,
    fenceEnabled: session?.enableScreenFencing === true && contentReady,
  };
}
