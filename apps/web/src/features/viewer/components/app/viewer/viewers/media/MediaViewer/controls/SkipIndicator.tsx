import { useEffect, useRef, useState } from "react";

import { FastForward, Rewind } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { SEEK_EVENT } from "../seekEvents";

export function SkipIndicator() {
  const [skipAmount, setSkipAmount] = useState<number | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleSeek = (event: Event) => {
      const customEvent = event as CustomEvent<number>;
      const offset = customEvent.detail;
      setSkipAmount(offset);

      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      timeoutRef.current = setTimeout(() => {
        setSkipAmount(null);
      }, 1000);
    };

    window.addEventListener(SEEK_EVENT, handleSeek);

    return () => {
      window.removeEventListener(SEEK_EVENT, handleSeek);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  if (skipAmount === null) {
    return null;
  }

  const isForward = skipAmount > 0;
  const displayAmount = Math.abs(skipAmount);

  return (
    <div
      className={cn(
        "pointer-events-none absolute top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2",
        "flex items-center gap-2 rounded-lg bg-black/80 px-4 py-3 text-white",
        "animate-in fade-in-0 zoom-in-95 duration-200",
      )}
    >
      {isForward ? (
        <FastForward className="size-6" />
      ) : (
        <Rewind className="size-6" />
      )}
      <span className="text-lg font-semibold tabular-nums">
        {isForward ? "+" : "-"}
        {displayAmount}s
      </span>
    </div>
  );
}
