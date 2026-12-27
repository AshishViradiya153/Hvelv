import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

const DEFAULT_SCROLL_AMOUNT = 200;

export interface HorizontalScrollOptions {
  enabled?: boolean | undefined;
  scrollAmount?: number | undefined;
}

export interface HorizontalScrollReturn<T extends HTMLElement = HTMLElement> {
  ref: RefObject<T | null>;
  canScrollLeft: boolean;
  canScrollRight: boolean;
  scroll: (direction: "left" | "right") => void;
}

function checkScrollability(
  container: HTMLElement | null,
  setCanScrollLeft: (v: boolean) => void,
  setCanScrollRight: (v: boolean) => void,
) {
  if (!container) return;

  const { scrollLeft, scrollWidth, clientWidth } = container;
  const hasOverflow = scrollWidth > clientWidth;

  if (!hasOverflow) {
    setCanScrollLeft(false);
    setCanScrollRight(false);
    return;
  }
  setCanScrollLeft(scrollLeft > 0);
  setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 0.5);
}

export function useHorizontalScroll<T extends HTMLElement = HTMLElement>(
  options: HorizontalScrollOptions = {},
): HorizontalScrollReturn<T> {
  const { enabled = true, scrollAmount = DEFAULT_SCROLL_AMOUNT } = options;
  const ref = useRef<T | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const check = useCallback(() => {
    checkScrollability(ref.current, setCanScrollLeft, setCanScrollRight);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const container = ref.current;
    if (!container) return;

    const timeoutId = setTimeout(check, 0);
    const delayedId = setTimeout(check, 150);
    const resizeObserver = new ResizeObserver(() => {
      requestAnimationFrame(check);
    });
    resizeObserver.observe(container);
    container.addEventListener("scroll", check, { passive: true });
    const mutationObserver = new MutationObserver(() => {
      requestAnimationFrame(check);
    });
    mutationObserver.observe(container, { childList: true, subtree: true });

    return () => {
      clearTimeout(timeoutId);
      clearTimeout(delayedId);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      container.removeEventListener("scroll", check);
    };
  }, [enabled, check]);

  const scroll = useCallback(
    (direction: "left" | "right") => {
      const container = ref.current as HTMLElement | null;
      if (!container) return;

      const { scrollLeft, scrollWidth, clientWidth } = container;
      const targetScroll =
        direction === "left"
          ? Math.max(0, scrollLeft - scrollAmount)
          : Math.min(scrollWidth - clientWidth, scrollLeft + scrollAmount);
      container.scrollTo({ left: targetScroll, behavior: "smooth" });
    },
    [scrollAmount],
  );

  return { ref, canScrollLeft, canScrollRight, scroll };
}
