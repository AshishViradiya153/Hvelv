"use client";

import { useState } from "react";

import { cn } from "@hvelv/ui/lib/utils";

import type { BreakdownSlice } from "@/features/analytics/schemas/deviceBreakdown";
import { formatPercent } from "@/lib/utils/text/format";

import { DEVICE_GAUGE_COLORS } from "./deviceGaugeColors";

const CX = 100;
const CY = 100;
const RADIUS = 80;
const STROKE = 18;
const STROKE_HOVER = 22;
const GAP_DEGREES = 3;

interface DeviceGaugeProps {
  items: BreakdownSlice[];
  total: number;
  totalLabel: string;
  colorMap?: Record<string, string> | undefined;
  label?: string | undefined;
}

function point(angleDeg: number, r = RADIUS) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: CX + r * Math.cos(rad),
    y: CY - r * Math.sin(rad),
  };
}

export function DeviceGauge({
  items,
  total,
  totalLabel,
  colorMap = DEVICE_GAUGE_COLORS,
  label,
}: DeviceGaugeProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const visible = items.filter((item) => item.count > 0);
  const gap = visible.length > 1 ? GAP_DEGREES : 0;

  let cursor = 180;
  const segments = visible.map((item) => {
    const sweep = total > 0 ? (item.count / total) * 180 : 0;
    const startAngle = cursor - gap / 2;
    const endAngle = cursor - sweep + gap / 2;
    const midAngle = cursor - sweep / 2;
    const start = point(startAngle);
    const end = point(endAngle);
    const tip = point(midAngle, RADIUS + 18);
    cursor -= sweep;
    return {
      key: item.key,
      label: item.label,
      count: item.count,
      pct: item.pct,
      tip,
      d: `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${RADIUS} ${RADIUS} 0 0 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
      color: colorMap[item.key] ?? colorMap["other"] ?? "var(--chart-1)",
    };
  });

  const hovered = segments.find((s) => s.key === hoveredKey) ?? null;

  const trackStart = point(180);
  const trackEnd = point(0);

  const summary = visible
    .map((item) => `${item.label} ${formatPercent(item.pct)}`)
    .join(", ");

  return (
    <div className="relative mx-auto w-full max-w-[11rem]">
      <svg
        viewBox="0 0 200 112"
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label={
          summary
            ? `${label ?? ""}: ${summary}`
            : `No ${(label ?? "").toLowerCase()} data available`
        }
      >
        {segments.length === 0 ? (
          <path
            d={`M ${trackStart.x.toFixed(2)} ${trackStart.y.toFixed(2)} A ${RADIUS} ${RADIUS} 0 0 1 ${trackEnd.x.toFixed(2)} ${trackEnd.y.toFixed(2)}`}
            fill="none"
            stroke="var(--border)"
            strokeWidth={STROKE}
            strokeLinecap="round"
          />
        ) : null}
        {segments.map((segment) => {
          const isHovered = hoveredKey === segment.key;
          const dimmed = hoveredKey !== null && !isHovered;
          return (
            <path
              key={segment.key}
              d={segment.d}
              fill="none"
              stroke={segment.color}
              strokeWidth={isHovered ? STROKE_HOVER : STROKE}
              strokeLinecap="round"
              className={cn(
                "cursor-pointer transition-[stroke-width,opacity] duration-150",
                dimmed && "opacity-35",
              )}
              onMouseEnter={() => setHoveredKey(segment.key)}
              onMouseLeave={() => setHoveredKey(null)}
            />
          );
        })}
      </svg>

      {hovered ? (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full"
          style={{
            left: `${(hovered.tip.x / 200) * 100}%`,
            top: `${(hovered.tip.y / 112) * 100}%`,
          }}
        >
          <div className="bg-secondary text-secondary-foreground border-border/50 rounded-md border px-2.5 py-1.5 text-xs whitespace-nowrap shadow-sm">
            <span className="font-medium">{hovered.label}</span>
            <span className="text-secondary-foreground/70 mx-1.5">·</span>
            <span className="tabular-nums">
              {hovered.count.toLocaleString()}
            </span>
            <span className="text-secondary-foreground/70 mx-1.5">·</span>
            <span className="tabular-nums">{formatPercent(hovered.pct)}</span>
          </div>
        </div>
      ) : null}

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-[10%] text-center">
        <span className="text-foreground text-2xl font-semibold tabular-nums">
          {total.toLocaleString()}
        </span>
        <span className="text-muted-foreground text-xs">{totalLabel}</span>
      </div>
    </div>
  );
}
