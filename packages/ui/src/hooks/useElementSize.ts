"use client";

import * as React from "react";

const DEFAULT_HEIGHT = 320;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

export interface ElementSizeOptions {
  minHeight?: number | undefined;
  /** Measure before paint, for layouts whose first paint depends on the size. */
  layout?: boolean | undefined;
  /** Border-box sub-pixel size instead of the rounded content box. */
  measure?: "content" | "rect" | undefined;
}

export function useElementSize<T extends HTMLElement>(
  options: ElementSizeOptions = {},
) {
  const { minHeight = DEFAULT_HEIGHT, measure = "content" } = options;
  const ref = React.useRef<T | null>(null);
  const [size, setSize] = React.useState({ width: 0, height: minHeight });

  useIsomorphicLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    const update = (width: number, height: number) => {
      const nextWidth = measure === "rect" ? width : Math.floor(width);
      const nextHeight =
        measure === "rect" ? height : Math.max(minHeight, Math.floor(height));
      setSize((current) =>
        current.width === nextWidth && current.height === nextHeight
          ? current
          : { width: nextWidth, height: nextHeight },
      );
    };

    const measureElement = () => {
      if (measure === "rect") {
        const rect = element.getBoundingClientRect();
        update(rect.width, rect.height);
      } else {
        update(element.clientWidth, element.clientHeight);
      }
    };

    measureElement();

    const observer = new ResizeObserver((entries) => {
      if (measure === "rect") {
        measureElement();
        return;
      }
      const entry = entries[0];
      if (!entry) return;
      update(entry.contentRect.width, entry.contentRect.height);
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, [measure, minHeight]);

  return { ref, width: size.width, height: size.height };
}
