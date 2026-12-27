import { useCallback, useEffect, useRef, useState } from "react";

export function useViewport() {
  const parentRef = useRef<HTMLDivElement | null>(null);
  const [viewportHeight, setViewportHeight] = useState(800);
  const [viewportWidth, setViewportWidth] = useState(1024);
  const [scrollContainer, setScrollContainer] = useState<HTMLDivElement | null>(
    null,
  );

  const setParentRef = useCallback((node: HTMLDivElement | null) => {
    parentRef.current = node;
    setScrollContainer((prev) => (prev === node ? prev : node));
  }, []);

  useEffect(() => {
    const updateViewportSize = () => {
      const el = parentRef.current;
      if (el) {
        const availableHeight = el.clientHeight || window.innerHeight - 80;
        setViewportHeight(availableHeight);
        setViewportWidth(el.clientWidth || window.innerWidth);
      } else {
        setViewportHeight(window.innerHeight - 80);
        setViewportWidth(window.innerWidth);
      }
    };

    updateViewportSize();
    window.addEventListener("resize", updateViewportSize);

    const observer = new ResizeObserver(() => {
      updateViewportSize();
    });

    const el = parentRef.current;
    if (el) observer.observe(el);

    return () => {
      window.removeEventListener("resize", updateViewportSize);
      observer.disconnect();
    };
  }, [scrollContainer]);

  return {
    parentRef,
    setParentRef,
    viewportHeight,
    viewportWidth,
    scrollContainer,
  };
}
