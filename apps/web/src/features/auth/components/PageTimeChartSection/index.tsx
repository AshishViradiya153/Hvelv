"use client";

import { useLingui } from "@lingui/react/macro";

import { cn } from "@hvelv/ui/lib/utils";

import { DEFAULT_POINTS, DEFAULT_VIEWER } from "./constants";
import { PageTimeChartTooltip } from "./PageTimeChartTooltip";
import type { PageTimeChartProps } from "./types";
import { usePageTimeChart } from "./usePageTimeChart";

export function PageTimeChartSection({
  points = DEFAULT_POINTS,
  viewer,
  chartHeightPx = 480,
  animationMs = 900,
  fullHeight = true,
  className,
}: PageTimeChartProps) {
  const { t } = useLingui();
  const effectivePoints = points;
  const effectiveViewer = viewer ?? DEFAULT_VIEWER;

  const {
    containerRef,
    canvasWrapRef,
    canvasRef,
    hover,
    setHover,
    chartCardSize,
    handleCanvasMouseMove,
  } = usePageTimeChart({
    points: effectivePoints,
    chartHeightPx,
    animationMs,
    fullHeight,
  });

  return (
    <div
      ref={containerRef}
      className={cn("relative h-full w-full overflow-hidden", className)}
      onMouseLeave={() => setHover(null)}
    >
      <div
        ref={canvasWrapRef}
        className={cn("w-full overflow-hidden", fullHeight && "h-full")}
        style={{ height: fullHeight ? "100%" : chartHeightPx }}
      >
        <canvas
          ref={canvasRef}
          className={cn("block h-full w-full select-none")}
          style={{ height: "100%" }}
          role="img"
          aria-label={t`ASCII canvas chart showing time spent per page`}
          onMouseMove={handleCanvasMouseMove}
        />
      </div>

      {hover ? (
        <PageTimeChartTooltip
          hover={hover}
          points={effectivePoints}
          viewer={effectiveViewer}
          chartCardSize={chartCardSize}
        />
      ) : null}
    </div>
  );
}
