import { useEffect, type RefObject } from "react";

import { clamp as clampNumber } from "@hvelv/shared/lib/math";

import { formatTime } from "@/lib/utils/text/format";

import {
  easeOutCubic,
  getScopedCssVarHsl,
  relativeLuminance,
  resolveCssColor,
  resolveTailwindColor,
  rgbaFromResolvedRgb,
  rgbFromResolvedRgb,
} from "./chartColors";
import type { AsciiCanvasLayout, PageTimePoint } from "./types";

interface PageTimeChartCanvasOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  containerRef: RefObject<HTMLDivElement | null>;
  animationStartRef: RefObject<number | null>;
  hoverAnimStartRef: RefObject<number | null>;
  hoverIndexRef: RefObject<number | null>;
  canvasRafIdRef: RefObject<number | null>;
  kickCanvasRafRef: RefObject<(() => void) | null>;
  animateIn: boolean;
  animationMs: number;
  effectiveChartHeightPx: number;
  canvasWidth: number;
  layout: AsciiCanvasLayout;
  maxSeconds: number;
  pointsForChart: PageTimePoint[];
  xLabelPages: Set<number> | null;
}

export function usePageTimeChartCanvas({
  canvasRef,
  containerRef,
  animationStartRef,
  hoverAnimStartRef,
  hoverIndexRef,
  canvasRafIdRef,
  kickCanvasRafRef,
  animateIn,
  animationMs,
  effectiveChartHeightPx,
  canvasWidth,
  layout,
  maxSeconds,
  pointsForChart,
  xLabelPages,
}: PageTimeChartCanvasOptions) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.max(1, Math.floor(window.devicePixelRatio || 1));
    const widthPx = Math.max(1, canvasWidth);
    const heightPx = Math.max(1, effectiveChartHeightPx);

    canvas.width = widthPx * dpr;
    canvas.height = heightPx * dpr;
    canvas.style.width = `${widthPx}px`;
    canvas.style.height = `${heightPx}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const { cellW, cellH, plotX, plotY, plotW, plotH, barW, gap } = layout;

    const fgCss = getScopedCssVarHsl(
      containerRef.current,
      "--foreground",
      "hsl(240 10% 3.9%)",
    );
    const highlightCss = getScopedCssVarHsl(
      containerRef.current,
      "--primary",
      "hsl(262 83% 58%)",
    );

    const fg = resolveCssColor(containerRef.current, fgCss, "rgb(10,10,11)");
    const mutedBase = resolveTailwindColor(
      containerRef.current,
      "text-muted-foreground",
      "color",
      "rgba(0,0,0,0.55)",
    );
    const borderBase = resolveTailwindColor(
      containerRef.current,
      "border-border",
      "backgroundColor",
      "rgba(0,0,0,0.28)",
    );

    const fgRgb = rgbFromResolvedRgb(fg);
    const fgLum = fgRgb ? relativeLuminance(fgRgb) : 0.5;

    const labelAlpha = fgLum > 0.6 ? 0.9 : 0.85;
    const gridAlpha = fgLum > 0.6 ? 0.55 : 0.28;
    const axisAlpha = fgLum > 0.6 ? 0.7 : 0.45;
    const crosshairAlpha = fgLum > 0.6 ? 0.75 : 0.45;

    const muted = rgbaFromResolvedRgb(mutedBase, labelAlpha, mutedBase);
    const grid = rgbaFromResolvedRgb(borderBase, gridAlpha, borderBase);
    const crosshair = rgbaFromResolvedRgb(mutedBase, crosshairAlpha, mutedBase);
    const highlightFromVars = resolveCssColor(
      containerRef.current,
      highlightCss,
      "rgb(124,58,237)",
    );
    const highlight = resolveTailwindColor(
      containerRef.current,
      "bg-primary",
      "backgroundColor",
      highlightFromVars,
    );

    const fontSize = 13;
    const fontFamily =
      'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
    ctx.font = `${fontSize}px ${fontFamily}`;
    ctx.textBaseline = "top";

    const draw = (now: number) => {
      if (animateIn && animationStartRef.current === null) {
        animationStartRef.current = now;
      }

      const start = animationStartRef.current ?? now;
      const t = animateIn
        ? clampNumber((now - start) / Math.max(1, animationMs), 0, 1)
        : 0;
      const p = easeOutCubic(t);
      const hoverIndex = hoverIndexRef.current;
      const hoverStart = hoverAnimStartRef.current ?? now;
      const hoverT =
        hoverIndex != null ? clampNumber((now - hoverStart) / 600, 0, 1) : 0;
      const hoverEase = easeOutCubic(hoverT);

      ctx.clearRect(0, 0, widthPx, heightPx);

      ctx.fillStyle = grid;
      const y0 = plotY;
      const y1 = plotY + plotH;
      const x0 = plotX;
      const x1 = plotX + plotW;

      const gridYTicks = 10;
      for (let tick = 0; tick < gridYTicks; tick++) {
        const frac = tick / (gridYTicks - 1); // 0 -> bottom, 1 -> top
        const dy = Math.round(frac * (plotH - 1));
        const y = (y0 + (plotH - 1 - dy)) * cellH;
        for (let cx = x0; cx < x1; cx++) {
          ctx.fillText("─", cx * cellW, y);
        }
      }

      ctx.fillStyle = rgbaFromResolvedRgb(mutedBase, axisAlpha, mutedBase);
      for (let ry = y0; ry < y1; ry++) {
        ctx.fillText("│", (plotX - 1) * cellW, ry * cellH);
      }
      ctx.fillText("└", (plotX - 1) * cellW, (y1 - 1) * cellH);

      ctx.fillStyle = muted;
      const yTicks = 10;
      for (let tick = 0; tick < yTicks; tick++) {
        const frac = 1 - tick / (yTicks - 1);
        const seconds = Math.round(maxSeconds * frac);
        const text = tick === yTicks - 1 ? "0:00" : formatTime(seconds);
        const y = y0 + Math.round((1 - frac) * (plotH - 1));
        ctx.fillText(text.padStart(5, " "), (plotX - 7) * cellW, y * cellH);
      }

      const n = pointsForChart.length;
      for (let i = 0; i < n; i++) {
        const point = pointsForChart[i];
        if (!point) continue;
        const ratio = clampNumber(point.seconds / maxSeconds, 0, 1);
        const baseHeightChars = Math.max(
          1,
          Math.round(ratio * (plotH - 1) * p),
        );
        const heightChars =
          hoverIndex === i
            ? Math.max(1, Math.round(baseHeightChars * hoverEase))
            : baseHeightChars;
        const xStart = plotX + i * (barW + gap);

        const isHovered = hoverIndex === i;
        ctx.fillStyle = isHovered ? highlight : fg;
        ctx.globalAlpha = 1;

        for (let bx = 0; bx < barW; bx++) {
          for (let by = 0; by < heightChars; by++) {
            const x = xStart + bx;
            const y = plotY + (plotH - 1 - by);
            if (x >= x1) continue;
            ctx.fillText("█", x * cellW, y * cellH);
          }
        }

        ctx.fillStyle = muted;
        const label = String(point.page).padStart(2, " ");
        const lx = xStart + Math.floor(barW / 2) - Math.floor(label.length / 2);
        ctx.fillText(label, lx * cellW, (plotY + plotH + 0.5) * cellH);
      }

      if (hoverIndex != null) {
        ctx.fillStyle = crosshair;
        const xStart = plotX + hoverIndex * (barW + gap);
        const xMid = xStart + Math.floor(barW / 2);
        for (let ry = plotY; ry < plotY + plotH; ry++) {
          ctx.fillText("│", xMid * cellW, ry * cellH);
        }
      }

      const keepAnimating = t < 1 || hoverIndexRef.current != null;
      if (keepAnimating) {
        canvasRafIdRef.current = requestAnimationFrame(draw);
      } else {
        canvasRafIdRef.current = null;
      }
    };

    kickCanvasRafRef.current = () => {
      if (canvasRafIdRef.current != null) return;
      canvasRafIdRef.current = requestAnimationFrame(draw);
    };
    kickCanvasRafRef.current();

    return () => {
      if (canvasRafIdRef.current != null) {
        cancelAnimationFrame(canvasRafIdRef.current);
        canvasRafIdRef.current = null;
      }
      kickCanvasRafRef.current = null;
    };
  }, [
    animateIn,
    animationMs,
    effectiveChartHeightPx,
    canvasWidth,
    layout,
    maxSeconds,
    pointsForChart,
    xLabelPages,
    animationStartRef,
    canvasRafIdRef,
    canvasRef,
    containerRef,
    hoverAnimStartRef,
    hoverIndexRef,
    kickCanvasRafRef,
  ]);
}
