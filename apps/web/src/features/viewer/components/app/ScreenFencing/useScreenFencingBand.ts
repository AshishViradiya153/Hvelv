"use client";

import { useEffect, useRef } from "react";

import { DEFAULT_FENCING_SETTINGS } from "./settings";

interface Band {
  overlayRef: React.RefObject<HTMLDivElement | null>;
}

const LERP = 0.35;
const KEY_STEP_PX = 24;
const COARSE_POINTER_QUERY = "(pointer: coarse)";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** rAF band tracker, zero renders after mount; input binds to `surface` (veil is pointer-events-none). */
export function useScreenFencingBand(
  surfaceRef: React.RefObject<HTMLElement | null>,
  enabled: boolean,
): Band {
  const overlayRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const surface = surfaceRef.current;
    const overlay = overlayRef.current;
    if (!surface || !overlay) return;

    const config = DEFAULT_FENCING_SETTINGS;

    const state = {
      y: 0,
      targetY: 0,
      h: 0,
      targetH: 0,
      coarse: false,
      reducedMotion: false,
    };

    const canMatch =
      typeof window.matchMedia === "function"
        ? window.matchMedia.bind(window)
        : null;
    const coarseQuery = canMatch ? canMatch(COARSE_POINTER_QUERY) : null;
    const reducedQuery = canMatch ? canMatch(REDUCED_MOTION_QUERY) : null;
    const syncMedia = () => {
      state.coarse = coarseQuery?.matches ?? false;
      state.reducedMotion = reducedQuery?.matches ?? false;
    };
    syncMedia();
    coarseQuery?.addEventListener("change", syncMedia);
    reducedQuery?.addEventListener("change", syncMedia);

    const bandHalf = () => (state.coarse ? config.touchBand : config.band);

    // Measuring forces sync layout, so refresh on scroll/resize only.
    let rect = overlay.getBoundingClientRect();
    const refreshRect = () => {
      rect = overlay.getBoundingClientRect();
    };

    const setVars = (y: number, h: number) => {
      overlay.style.setProperty("--fy", `${y.toFixed(1)}px`);
      overlay.style.setProperty("--fh-in", `${(h * 0.55).toFixed(1)}px`);
      overlay.style.setProperty("--fh-out", `${h.toFixed(1)}px`);
    };

    const clampY = (y: number) => Math.min(Math.max(y, 0), rect.height);

    const centerY = () => {
      refreshRect();
      return Math.min(rect.height / 2, 420);
    };

    state.targetY = centerY();
    state.y = state.targetY;
    state.targetH = bandHalf();
    state.h = state.reducedMotion ? state.targetH : 0;
    setVars(state.y, state.h);

    let raf = 0;
    let idleTimer = 0;
    let disposed = false;

    const runLoop = () => {
      if (raf || disposed) return;
      raf = requestAnimationFrame(tick);
    };

    function tick() {
      raf = 0;
      if (disposed) return;

      if (state.reducedMotion) {
        state.y = state.targetY;
        state.h = state.targetH;
      } else {
        state.y += (state.targetY - state.y) * LERP;
        state.h += (state.targetH - state.h) * LERP;
        if (Math.abs(state.targetY - state.y) < 0.5) state.y = state.targetY;
        if (Math.abs(state.targetH - state.h) < 0.5) state.h = state.targetH;
      }
      setVars(state.y, Math.max(state.h, 0));

      if (state.y !== state.targetY || state.h !== state.targetH) runLoop();
    }

    const scheduleIdle = () => {
      clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        state.targetH = 0;
        runLoop();
      }, config.idleMs);
    };

    runLoop();
    scheduleIdle();

    const wake = (clientY: number) => {
      state.targetY = clampY(clientY - rect.top);
      state.targetH = bandHalf();
      runLoop();
      scheduleIdle();
    };

    const onPointerMove = (e: PointerEvent) => wake(e.clientY);
    const onPointerDown = (e: PointerEvent) => {
      wake(e.clientY);
      if (state.reducedMotion) {
        state.y = state.targetY;
        state.h = bandHalf();
        setVars(state.y, state.h);
      }
    };
    const collapse = () => {
      clearTimeout(idleTimer);
      state.targetH = 0;
      runLoop();
    };
    const onVisibility = () => {
      if (document.hidden) collapse();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (target?.isContentEditable) return;

      const dy =
        e.key === "ArrowUp"
          ? -KEY_STEP_PX
          : e.key === "ArrowDown"
            ? KEY_STEP_PX
            : null;
      if (dy === null) return;
      e.preventDefault();

      state.targetY = clampY(state.targetY + dy);
      state.targetH = bandHalf();
      runLoop();
      scheduleIdle();
    };

    const onResize = () => {
      refreshRect();
      state.targetY = clampY(state.targetY);
      runLoop();
    };

    surface.addEventListener("pointermove", onPointerMove, { passive: true });
    surface.addEventListener("pointerdown", onPointerDown, { passive: true });
    surface.addEventListener("pointerleave", collapse);
    surface.addEventListener("scroll", refreshRect, {
      capture: true,
      passive: true,
    });
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", collapse);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      clearTimeout(idleTimer);
      coarseQuery?.removeEventListener("change", syncMedia);
      reducedQuery?.removeEventListener("change", syncMedia);
      surface.removeEventListener("pointermove", onPointerMove);
      surface.removeEventListener("pointerdown", onPointerDown);
      surface.removeEventListener("pointerleave", collapse);
      surface.removeEventListener("scroll", refreshRect, { capture: true });
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", collapse);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
    };
  }, [surfaceRef, enabled]);

  return { overlayRef };
}
