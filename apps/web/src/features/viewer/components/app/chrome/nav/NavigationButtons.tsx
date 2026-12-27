"use client";

import type { ReactNode, SVGProps } from "react";

import { Button } from "@hvelv/ui/components/button";
import { cn } from "@hvelv/ui/lib/utils";

import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";

type PageNavDirection = "up" | "down" | "left" | "right";

const UP_PATH =
  "M8 15a.5.5 0 0 0 .5-.5V2.707l3.146 3.147a.5.5 0 0 0 .708-.708l-4-4a.5.5 0 0 0-.708 0l-4 4a.5.5 0 1 0 .708.708L7.5 2.707V14.5a.5.5 0 0 0 .5.5";
const RIGHT_PATH =
  "M1 8a.5.5 0 0 1 .5-.5h11.793l-3.147-3.146a.5.5 0 0 1 .708-.708l4 4a.5.5 0 0 1 0 .708l-4 4a.5.5 0 0 1-.708-.708L13.293 8.5H1.5A.5.5 0 0 1 1 8";
const DOWN_PATH =
  "M8 1a.5.5 0 0 1 .5.5v11.793l3.146-3.147a.5.5 0 0 1 .708.708l-4 4a.5.5 0 0 1-.708 0l-4-4a.5.5 0 0 1 .708-.708L7.5 13.293V1.5A.5.5 0 0 1 8 1";
const LEFT_PATH =
  "M15 8a.5.5 0 0 0-.5-.5H2.707l3.147-3.146a.5.5 0 1 0-.708-.708l-4 4a.5.5 0 0 0 0 .708l4 4a.5.5 0 0 0 .708-.708L2.707 8.5H14.5A.5.5 0 0 0 15 8";

const PAGE_NAV_PATHS: Record<PageNavDirection, string> = {
  up: UP_PATH,
  right: RIGHT_PATH,
  down: DOWN_PATH,
  left: LEFT_PATH,
};

function PageNavIcon({
  direction,
  ...props
}: SVGProps<SVGSVGElement> & { direction: PageNavDirection }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" {...props}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d={PAGE_NAV_PATHS[direction]}
      />
    </svg>
  );
}

interface NavigationButtonsProps {
  currentPageNumber: number;
  maxPages: number;
  placement: "bottom-dock" | "right-stack";
  /** vertical views use up/down arrows, horizontal views left/right. */
  navDirection?: "vertical" | "horizontal" | undefined;
  onPreviousPage: () => void;
  onNextPage: () => void;
  showPageIndicator?: boolean | undefined;
  showTooltips?: boolean | undefined;
  /** bottom-center (right-stack) or inside the dock (bottom-dock). */
  searchSlot?: ReactNode | undefined;
  searchActive?: boolean | undefined;
}

const sideButtonClass =
  "bg-background/85 border-border/80 hover:bg-background/95 hover:border-primary/70 pointer-events-auto h-12 w-12 rounded-full border shadow-md opacity-70 backdrop-blur-md transition-all duration-200 hover:scale-105 hover:opacity-100 active:scale-95 disabled:opacity-40 disabled:hover:scale-100 motion-reduce:transform-none motion-reduce:transition-none";

const dockButtonClass =
  "bg-background/90 border-border/70 hover:bg-background hover:border-primary/60 pointer-events-auto h-11 w-11 rounded-full border shadow-sm transition-all duration-200 hover:scale-105 active:scale-95 disabled:opacity-40 disabled:hover:scale-100 motion-reduce:transform-none motion-reduce:transition-none";

export function NavigationButtons({
  currentPageNumber,
  maxPages,
  placement,
  navDirection = "vertical",
  onPreviousPage,
  onNextPage,
  showPageIndicator = false,
  showTooltips = false,
  searchSlot,
  searchActive = false,
}: NavigationButtonsProps) {
  const messages = useViewerMessages();

  const canPrevious = currentPageNumber > 1;
  const canNext = currentPageNumber < maxPages;
  const hasNav = maxPages > 1;

  const horizontal = navDirection === "horizontal";
  const prevDirection: PageNavDirection = horizontal ? "left" : "up";
  const nextDirection: PageNavDirection = horizontal ? "right" : "down";

  const prevTooltip = showTooltips ? messages.previousPage : undefined;
  const nextTooltip = showTooltips ? messages.nextPage : undefined;

  if (placement === "right-stack") {
    return (
      <>
        {hasNav && (
          <div className="pointer-events-none absolute top-1/2 right-3 z-10 flex -translate-y-1/2 flex-col items-center gap-3 md:right-5">
            <Button
              onClick={onPreviousPage}
              disabled={!canPrevious}
              variant="ghost"
              size="icon"
              className={sideButtonClass}
              aria-label={messages.previousPage}
              tooltip={prevTooltip}
              tooltipSide="left"
              icon={
                <PageNavIcon
                  direction={prevDirection}
                  className="text-foreground h-6! w-6!"
                />
              }
            />
            <Button
              onClick={onNextPage}
              disabled={!canNext}
              variant="ghost"
              size="icon"
              className={sideButtonClass}
              aria-label={messages.nextPage}
              tooltip={nextTooltip}
              tooltipSide="left"
              icon={
                <PageNavIcon
                  direction={nextDirection}
                  className="text-foreground h-6! w-6!"
                />
              }
            />
          </div>
        )}

        {searchSlot && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-50 flex items-center justify-center px-4 pb-4">
            <div className="pointer-events-auto flex w-full max-w-xs items-center justify-center">
              {searchSlot}
            </div>
          </div>
        )}
      </>
    );
  }

  const showDock = hasNav || Boolean(searchSlot);
  if (!showDock) return null;

  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-0 z-50 flex justify-center px-3"
      style={{
        paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)",
      }}
    >
      <div
        className={cn(
          "border-border/70 bg-background/90 pointer-events-auto flex items-center gap-1.5 rounded-full border p-1 shadow-md backdrop-blur-xl",
          searchActive
            ? "w-full max-w-xs"
            : "w-auto max-w-[calc(100vw-1.5rem)]",
        )}
      >
        {searchActive ? (
          <div className="min-w-0 flex-1">{searchSlot}</div>
        ) : (
          <>
            {hasNav && (
              <Button
                onClick={onPreviousPage}
                disabled={!canPrevious}
                variant="ghost"
                size="icon"
                className={dockButtonClass}
                aria-label={messages.previousPage}
                tooltip={prevTooltip}
                icon={
                  <PageNavIcon
                    direction={prevDirection}
                    className="text-foreground h-6! w-6!"
                  />
                }
              />
            )}
            {showPageIndicator && hasNav && (
              <span
                className="text-foreground px-1 text-xs font-medium tabular-nums"
                aria-live="polite"
              >
                {currentPageNumber} / {maxPages}
              </span>
            )}
            {hasNav && (
              <Button
                onClick={onNextPage}
                disabled={!canNext}
                variant="ghost"
                size="icon"
                className={dockButtonClass}
                aria-label={messages.nextPage}
                tooltip={nextTooltip}
                icon={
                  <PageNavIcon
                    direction={nextDirection}
                    className="text-foreground h-6! w-6!"
                  />
                }
              />
            )}
            {searchSlot && (
              <>
                <div
                  className="bg-border mx-1.5 h-7 w-px shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">{searchSlot}</div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
