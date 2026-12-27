"use client";

import * as React from "react";

export function useResizableInDialog() {
  const isResizingRef = React.useRef(false);

  React.useEffect(() => {
    const clear = () => {
      isResizingRef.current = false;
    };
    window.addEventListener("pointerup", clear);
    window.addEventListener("pointercancel", clear);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("pointerup", clear);
      window.removeEventListener("pointercancel", clear);
      window.removeEventListener("blur", clear);
    };
  }, []);

  const panelGroupProps = React.useMemo(
    () => ({
      onLayoutChange: () => {
        isResizingRef.current = true;
      },
      onLayoutChanged: () => {
        isResizingRef.current = false;
      },
    }),
    [],
  );

  const handleProps = React.useMemo(
    () => ({
      onPointerDown: () => {
        isResizingRef.current = true;
      },
    }),
    [],
  );

  const dialogContentProps = React.useMemo(
    () => ({
      onPointerDownOutside: (event: { preventDefault: () => void }) => {
        if (isResizingRef.current) event.preventDefault();
      },
      onInteractOutside: (event: { preventDefault: () => void }) => {
        if (isResizingRef.current) event.preventDefault();
      },
    }),
    [],
  );

  return { panelGroupProps, handleProps, dialogContentProps };
}
