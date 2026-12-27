import * as React from "react";
import createGlobe from "cobe";

import type { CobeArc, CobeMarker } from "./CobeGlobe.data";
import {
  angleDelta,
  clamp,
  sameLatLng,
  toMutableLatLng,
  toMutableRGB,
  type LatLng,
  type RGB,
} from "./globeMath";
import { useCobeGlobeAppearance } from "./useCobeGlobeAppearance";

interface CobeGlobeOptions {
  wrapperRef: React.RefObject<HTMLDivElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  baseColor: RGB;
  markerColor: RGB;
  glowColor: RGB;
  arcColor: RGB;
  dark: 0 | 1 | "auto";
  markers: readonly CobeMarker[];
  arcs: readonly CobeArc[];
  interactive: boolean;
  focusLocation: LatLng | null;
  focusLabel?: string | undefined;
  focusMarkerId?: string | undefined;
}

export function useCobeGlobe({
  wrapperRef,
  canvasRef,
  baseColor,
  markerColor,
  glowColor,
  arcColor,
  dark,
  markers,
  arcs,
  interactive,
  focusLocation,
  focusLabel,
  focusMarkerId,
}: CobeGlobeOptions) {
  const { effectiveDark, supportsAnchorPositioning } =
    useCobeGlobeAppearance(dark);

  const computedMarkers: readonly CobeMarker[] = React.useMemo(() => {
    if (!(focusLocation && focusMarkerId && focusLabel)) return markers;
    // Drop any pin at the same spot so we don't show e.g. "USA" + "Washington, DC".
    const withoutOverlap = markers.filter(
      (marker) => !sameLatLng(marker.location, focusLocation),
    );
    return [
      ...withoutOverlap,
      {
        id: focusMarkerId,
        label: focusLabel,
        location: focusLocation,
        size: 0.045,
      },
    ];
  }, [focusLabel, focusLocation, focusMarkerId, markers]);

  React.useEffect(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let phi = 0;
    let theta = 0.18;
    let scale = 1;
    const devicePixelRatio = Math.min(window.devicePixelRatio, 2);

    const getSize = () => {
      const rect = wrapper.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      return { width, height };
    };

    const pointerState = {
      dragging: false,
      pointerId: -1,
      lastX: 0,
      lastY: 0,
      vx: 0,
      vy: 0,
      lastT: 0,
    };

    const focusTarget = (() => {
      if (!focusLocation) return null;
      const [lat, lon] = focusLocation;
      const latRad = (lat * Math.PI) / 180;
      const lonRad = (lon * Math.PI) / 180;
      return {
        // COBE's "front" is offset; a quarter-turn aligns lon=0 closer to center.
        phi: -lonRad + Math.PI / 2,
        theta: clamp(latRad, -1.2, 1.2),
      };
    })();

    const focusFlyToUntil =
      focusTarget && focusMarkerId ? performance.now() + 1400 : 0;

    const initial = getSize();
    // COBE triangulates one sample per mapSample; smaller surfaces and
    // low-power devices do not need the desktop density.
    const nav = navigator as Navigator & { deviceMemory?: number };
    const lowPowerDevice =
      nav.hardwareConcurrency <= 4 || (nav.deviceMemory ?? 8) <= 4;
    const mapSamples =
      initial.width < 640 ? 12_000 : lowPowerDevice ? 16_000 : 24_000;

    const globe = createGlobe(canvas, {
      devicePixelRatio,
      width: initial.width * devicePixelRatio,
      height: initial.height * devicePixelRatio,
      phi,
      theta,
      dark: effectiveDark,
      diffuse: 1.2,
      scale,
      mapSamples,
      mapBrightness: 6,
      baseColor: toMutableRGB(baseColor),
      markerColor: toMutableRGB(markerColor),
      glowColor: toMutableRGB(glowColor),
      markers: computedMarkers.map((computedMarker) => ({
        location: toMutableLatLng(computedMarker.location),
        size: computedMarker.size,
        ...(computedMarker.color
          ? { color: toMutableRGB(computedMarker.color) }
          : null),
        ...(computedMarker.id ? { id: computedMarker.id } : null),
      })),
      arcs: arcs.map((a) => ({
        from: toMutableLatLng(a.from),
        to: toMutableLatLng(a.to),
        ...(a.color ? { color: toMutableRGB(a.color) } : null),
        ...(a.id ? { id: a.id } : null),
      })),
      arcColor: toMutableRGB(arcColor),
      arcWidth: 0.55,
      arcHeight: 0.3,
      markerElevation: 0.02,
    });

    let rafId: number | null = null;
    let isVisible = true;
    let reducedMotionFrameDrawn = false;

    const canAnimate = () =>
      isVisible &&
      document.visibilityState === "visible" &&
      !(prefersReducedMotion && reducedMotionFrameDrawn);

    const stop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const schedule = () => {
      if (rafId !== null || !canAnimate()) return;
      rafId = window.requestAnimationFrame(animate);
    };

    const animate = () => {
      rafId = null;
      const now = performance.now();
      const shouldFlyTo =
        !pointerState.dragging && !!focusTarget && now < focusFlyToUntil;

      if (interactive && !pointerState.dragging && !shouldFlyTo) {
        pointerState.vx *= 0.92;
        pointerState.vy *= 0.92;
        phi += pointerState.vx;
        theta = clamp(theta + pointerState.vy, -1.2, 1.2);
      }

      if (shouldFlyTo) {
        pointerState.vx = 0;
        pointerState.vy = 0;
        const t = 0.08;
        phi += angleDelta(phi, focusTarget.phi) * t;
        theta = clamp(theta + (focusTarget.theta - theta) * t, -1.2, 1.2);
      }

      if (!prefersReducedMotion) {
        if (!shouldFlyTo) {
          phi += 0.004;
        }
      }

      if (shouldFlyTo && focusMarkerId) {
        const labelEl = wrapper.querySelector<HTMLElement>(
          `[data-cobe-id="${focusMarkerId}"]`,
        );
        if (labelEl) {
          const wRect = wrapper.getBoundingClientRect();
          const lRect = labelEl.getBoundingClientRect();
          const wrapperCx = wRect.left + wRect.width / 2;
          const labelCx = lRect.left + lRect.width / 2;
          const errorPx = labelCx - wrapperCx;

          const k = 0.9 / Math.max(320, wRect.width);
          phi -= errorPx * k;
        }
      }

      globe.update({ phi, theta, scale });
      // Reduced motion renders the fly-to (if any) and then stops entirely.
      if (prefersReducedMotion && !shouldFlyTo) {
        reducedMotionFrameDrawn = true;
        return;
      }
      schedule();
    };
    schedule();

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((entry) => entry.isIntersecting);
        if (isVisible) schedule();
        else stop();
      },
      { threshold: 0.01 },
    );
    intersectionObserver.observe(wrapper);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") schedule();
      else stop();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const onPointerDown = (e: PointerEvent) => {
      if (!interactive) return;
      pointerState.dragging = true;
      pointerState.pointerId = e.pointerId;
      pointerState.lastX = e.clientX;
      pointerState.lastY = e.clientY;
      pointerState.vx = 0;
      pointerState.vy = 0;
      pointerState.lastT = performance.now();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!interactive) return;
      if (!pointerState.dragging || e.pointerId !== pointerState.pointerId)
        return;

      const t = performance.now();
      const dt = Math.max(16, t - pointerState.lastT);
      pointerState.lastT = t;

      const dx = e.clientX - pointerState.lastX;
      const dy = e.clientY - pointerState.lastY;
      pointerState.lastX = e.clientX;
      pointerState.lastY = e.clientY;

      const rotateScale =
        1 / Math.max(240, wrapper.getBoundingClientRect().width);
      const dPhi = dx * rotateScale * 3.2;
      const dTheta = dy * rotateScale * 2.2;

      phi += dPhi;
      theta = clamp(theta + dTheta, -1.2, 1.2);

      pointerState.vx = dPhi / (dt / 16);
      pointerState.vy = dTheta / (dt / 16);
      if (prefersReducedMotion) {
        reducedMotionFrameDrawn = false;
        schedule();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!interactive) return;
      if (e.pointerId !== pointerState.pointerId) return;
      pointerState.dragging = false;
      pointerState.pointerId = -1;
    };

    const onWheel = (e: WheelEvent) => {
      if (!interactive) return;
      e.preventDefault();

      const delta = clamp(e.deltaY, -120, 120);
      const next = scale * (delta > 0 ? 0.94 : 1.06);
      scale = clamp(next, 0.85, 1.2);
      globe.update({ scale });
      if (prefersReducedMotion) {
        reducedMotionFrameDrawn = false;
        schedule();
      }
    };

    wrapper.addEventListener("pointerdown", onPointerDown);
    wrapper.addEventListener("pointermove", onPointerMove);
    wrapper.addEventListener("pointerup", onPointerUp);
    wrapper.addEventListener("pointercancel", onPointerUp);
    wrapper.addEventListener("wheel", onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      const next = getSize();
      globe.update({
        width: next.width * devicePixelRatio,
        height: next.height * devicePixelRatio,
      });
    });
    resizeObserver.observe(wrapper);

    return () => {
      stop();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      resizeObserver.disconnect();
      wrapper.removeEventListener("pointerdown", onPointerDown);
      wrapper.removeEventListener("pointermove", onPointerMove);
      wrapper.removeEventListener("pointerup", onPointerUp);
      wrapper.removeEventListener("pointercancel", onPointerUp);
      wrapper.removeEventListener("wheel", onWheel as EventListener);
      globe.destroy();
    };
  }, [
    arcColor,
    arcs,
    baseColor,
    canvasRef,
    effectiveDark,
    focusLabel,
    focusLocation,
    focusMarkerId,
    glowColor,
    interactive,
    markerColor,
    computedMarkers,
    wrapperRef,
  ]);

  return { computedMarkers, supportsAnchorPositioning };
}
