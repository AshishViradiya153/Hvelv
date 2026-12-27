"use client";

import * as React from "react";

import {
  DATA_CENTER_ARCS,
  DATA_CENTER_MARKERS,
  type CobeArc,
  type CobeMarker,
} from "./CobeGlobe.data";
import { CobeGlobeMarkerLabel } from "./CobeGlobeMarkerLabel";
import type { LatLng, RGB } from "./globeMath";
import { useCobeGlobe } from "./useCobeGlobe";

const DEFAULT_BASE_COLOR: RGB = [0.98, 0.98, 0.98];
const DEFAULT_ACCENT_COLOR: RGB = [0.2, 0.4, 1];

export function CobeGlobe({
  className,
  baseColor = DEFAULT_BASE_COLOR,
  markerColor = DEFAULT_ACCENT_COLOR,
  glowColor = DEFAULT_ACCENT_COLOR,
  dark = "auto",
  markers = DATA_CENTER_MARKERS,
  arcs = DATA_CENTER_ARCS,
  arcColor = DEFAULT_ACCENT_COLOR,
  showMarkerLabels = true,
  interactive = true,
  focusLocation = null,
  focusLabel,
  focusMarkerId,
}: {
  className?: string | undefined;
  baseColor?: RGB | undefined;
  markerColor?: RGB | undefined;
  glowColor?: RGB | undefined;
  dark?: 0 | 1 | "auto" | undefined;
  markers?: readonly CobeMarker[] | undefined;
  arcs?: readonly CobeArc[] | undefined;
  arcColor?: RGB | undefined;
  showMarkerLabels?: boolean | undefined;
  interactive?: boolean | undefined;
  focusLocation?: LatLng | null | undefined;
  focusLabel?: string | undefined;
  focusMarkerId?: string | undefined;
}) {
  const wrapperRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  const { computedMarkers, supportsAnchorPositioning } = useCobeGlobe({
    wrapperRef,
    canvasRef,
    baseColor,
    markerColor,
    glowColor,
    dark,
    markers,
    arcs,
    arcColor,
    interactive,
    focusLocation,
    focusLabel,
    focusMarkerId,
  });

  return (
    <div
      ref={wrapperRef}
      className={[
        "relative touch-none select-none",
        interactive ? "cursor-grab active:cursor-grabbing" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <canvas ref={canvasRef} className="h-full w-full" />
      {showMarkerLabels &&
        supportsAnchorPositioning &&
        computedMarkers.map((computedMarker) => {
          if (!computedMarker.id || !computedMarker.label) return null;
          const isSelected =
            !!focusMarkerId && computedMarker.id === focusMarkerId;
          return (
            <CobeGlobeMarkerLabel
              key={computedMarker.id}
              marker={computedMarker}
              isSelected={isSelected}
            />
          );
        })}
    </div>
  );
}
