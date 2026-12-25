"use client";

import * as React from "react";

import { useElementSize } from "../hooks/useElementSize";
import { cn } from "../lib/utils";
import { Skeleton } from "./skeleton";

const THUMBNAIL_SIDEBAR_MIN_WIDTH = 768;

export function useElementWidth<TElement extends HTMLElement>() {
  const { ref, width } = useElementSize<TElement>({
    layout: true,
    measure: "rect",
  });
  return [ref, width] as const;
}

export function useInlineThumbnailSidebar(width: number) {
  return width >= THUMBNAIL_SIDEBAR_MIN_WIDTH;
}

export function DocViewerThumbnailSidebar({
  children,
  className,
  inline,
  open,
}: {
  children: React.ReactNode;
  className?: string | undefined;
  inline: boolean;
  open: boolean;
}) {
  const [transitionsReady, setTransitionsReady] = React.useState(false);
  const shouldAnimateSidebar = transitionsReady && open;

  React.useEffect(() => {
    let secondFrameId = 0;
    const firstFrameId = window.requestAnimationFrame(() => {
      secondFrameId = window.requestAnimationFrame(() => {
        setTransitionsReady(true);
      });
    });

    return () => {
      window.cancelAnimationFrame(firstFrameId);
      window.cancelAnimationFrame(secondFrameId);
    };
  }, []);

  return (
    <aside
      data-document-thumbnail-sidebar=""
      data-sidebar-mode={inline ? "inline" : "overlay"}
      data-sidebar-open={open ? "true" : "false"}
      inert={!open}
      aria-hidden={!open}
      className={cn(
        "bg-sidebar absolute inset-y-0 left-0 z-30 w-40 shrink-0 overflow-hidden border-r shadow-lg",
        shouldAnimateSidebar
          ? "transition-[translate,margin-left,border-color] duration-200 ease-out"
          : "transition-none",
        inline && "relative z-auto translate-x-0 shadow-none",
        open
          ? "ml-0 translate-x-0"
          : inline
            ? "pointer-events-auto -ml-40 border-r-0"
            : "pointer-events-none -translate-x-full border-r-0",
        className,
      )}
    >
      {children}
    </aside>
  );
}

export function DocViewerSidebarSkeleton({ inline }: { inline: boolean }) {
  if (!inline) return null;

  return (
    <div className="bg-sidebar flex w-40 shrink-0 flex-col gap-3 overflow-hidden border-r p-4">
      {[0, 1, 2].map((index) => (
        <div key={index} className="mx-auto w-20 shrink-0">
          <Skeleton className="aspect-8.5/11 w-full rounded-sm" />
          <Skeleton className="mx-auto mt-1.5 h-1.5 w-5 rounded-full" />
        </div>
      ))}
    </div>
  );
}
