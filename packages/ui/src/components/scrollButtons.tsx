"use client";

import { ChevronLeft, ChevronRight } from "@hvelv/ui/components/icons";

import { cn } from "../lib/utils";
import { Button } from "./button";

export interface ScrollButtonsProps {
  readonly canScrollLeft: boolean;
  readonly canScrollRight: boolean;
  readonly onScrollLeft: () => void;
  readonly onScrollRight: () => void;
  readonly position?: "inset" | "outset" | undefined;
}

export function ScrollButtons({
  canScrollLeft,
  canScrollRight,
  onScrollLeft,
  onScrollRight,
  position = "outset",
}: ScrollButtonsProps) {
  const isInset = position === "inset";
  const leftButtonClass = cn(
    "pointer-events-auto absolute shadow-none",
    isInset
      ? "left-0 h-full w-8 min-w-8 rounded-md bg-background/90 hover:bg-accent hover:text-accent-foreground"
      : "-left-8 h-full hover:bg-accent/50",
  );
  const rightButtonClass = cn(
    "pointer-events-auto absolute shadow-none",
    isInset
      ? "right-0 h-full w-8 min-w-8 rounded-md bg-background/90 hover:bg-accent hover:text-accent-foreground"
      : "-right-8 h-full hover:bg-accent/50",
  );

  return (
    <>
      {canScrollLeft && (
        <div className="pointer-events-none absolute top-0 bottom-0 left-0 z-10 flex items-center">
          <div className="from-background pointer-events-none h-full w-8 bg-linear-to-r to-transparent" />
          <Button
            variant="ghost"
            size="icon"
            className={leftButtonClass}
            onClick={onScrollLeft}
            aria-label="Scroll left"
            icon={<ChevronLeft className="h-4 w-4" />}
          />
        </div>
      )}
      {canScrollRight && (
        <div className="pointer-events-none absolute top-0 right-0 bottom-0 z-10 flex items-center">
          <Button
            variant="ghost"
            size="icon"
            className={rightButtonClass}
            onClick={onScrollRight}
            aria-label="Scroll right"
            icon={<ChevronRight className="h-4 w-4" />}
          />
          <div className="from-background pointer-events-none h-full w-8 bg-linear-to-l to-transparent" />
        </div>
      )}
    </>
  );
}
