"use client";

import type { Payload } from "recharts/types/component/DefaultTooltipContent";

import { useRecharts } from "../lib/recharts";
import { cn } from "../lib/utils";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "./chart";

export interface AreaChartProps {
  readonly data: Array<Record<string, unknown>>;
  readonly config: ChartConfig;
  readonly dataKeys: string[];
  readonly xAxisKey: string;
  readonly xAxisFormatter?:
    ((value: number | string | undefined) => string) | undefined;
  readonly yAxisFormatter?: ((value: number) => string) | undefined;
  readonly xAxisLabel?: string | undefined;
  readonly yAxisLabel?: string | undefined;
  readonly tooltipLabelFormatter?:
    ((label: string | number | undefined) => React.ReactNode) | undefined;
  readonly tooltipClassName?: string | undefined;
  readonly ariaLabel?: string | undefined;
  readonly tooltipFormatter?:
    | ((
        value: number | string,
        name: string,
        item: Payload<number | string, string>,
        index: number,
        payload: ReadonlyArray<Payload<number | string, string>>,
      ) => React.ReactNode)
    | undefined;
  readonly margin?:
    | {
        top?: number | undefined;
        right?: number | undefined;
        left?: number | undefined;
        bottom?: number | undefined;
      }
    | undefined;
  readonly className?: string | undefined;
  readonly useDottedPattern?: boolean | undefined;
  readonly stacked?: boolean | undefined;
  readonly stackId?: string | undefined;
  readonly stackIds?: Record<string, string> | undefined;
  readonly fillOpacity?: number | undefined;
  readonly strokeWidth?: number | undefined;
  readonly yAxisDomain?:
    | [number | "auto", number | "auto" | ((dataMax: number) => number)]
    | undefined;
  readonly allowDecimals?: boolean | undefined;
  readonly isPlaceholder?: boolean | undefined;
  readonly interpolationType?:
    | "basis"
    | "basisClosed"
    | "basisOpen"
    | "bumpX"
    | "bumpY"
    | "bump"
    | "linear"
    | "linearClosed"
    | "natural"
    | "monotoneX"
    | "monotoneY"
    | "monotone"
    | "step"
    | "stepBefore"
    | "stepAfter"
    | undefined;
}

const DottedBackgroundPattern = ({ config }: { config: ChartConfig }) => {
  const items = Object.fromEntries(
    Object.entries(config).map(([key, value]) => [key, value.color]),
  );
  return (
    <>
      {Object.entries(items).map(([key, value]) => (
        <pattern
          key={key}
          id={`dotted-background-pattern-${key}`}
          x="0"
          y="0"
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="5" cy="5" r="1.5" fill={value} opacity={0.5}></circle>
        </pattern>
      ))}
    </>
  );
};

export function AreaChartComponent({
  data,
  config,
  dataKeys,
  xAxisKey,
  xAxisFormatter,
  yAxisFormatter,
  xAxisLabel,
  yAxisLabel,
  tooltipLabelFormatter,
  tooltipFormatter,
  tooltipClassName,
  ariaLabel,
  margin = { top: 10, right: 10, left: 0, bottom: 0 },
  className,
  useDottedPattern = false,
  stacked = false,
  stackId,
  stackIds,
  fillOpacity = 0.3,
  strokeWidth = 2,
  yAxisDomain = [0, (dataMax: number) => dataMax + 1],
  allowDecimals = false,
  isPlaceholder = false,
  interpolationType = "natural",
}: AreaChartProps) {
  const recharts = useRecharts();
  const effectiveConfig: ChartConfig = isPlaceholder
    ? Object.fromEntries(
        Object.entries(config).map(([key, value]) => [
          key,
          {
            label: value.label,
            icon: value.icon,
            color: "var(--muted-foreground)",
          },
        ]),
      )
    : config;

  if (!recharts) {
    return <div className={cn("h-full w-full overflow-visible", className)} />;
  }

  const { Area, AreaChart, CartesianGrid, XAxis, YAxis } = recharts;

  return (
    <div className={cn("h-full w-full overflow-visible", className)}>
      <ChartContainer
        config={effectiveConfig}
        aria-label={ariaLabel}
        className="aspect-auto! h-full w-full [&>div]:flex! [&>div]:h-full! [&>div]:w-full! [&>div]:overflow-visible!"
      >
        <AreaChart
          accessibilityLayer
          data={data}
          margin={{
            top: margin.top ?? 10,
            right: margin.right ?? 10,
            bottom: xAxisLabel
              ? (margin.bottom ?? 0) + 20
              : (margin.bottom ?? 0),
            left: margin.left ?? 0,
          }}
        >
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey={xAxisKey}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={32}
            {...(xAxisFormatter ? { tickFormatter: xAxisFormatter } : {})}
            {...(xAxisLabel
              ? {
                  label: {
                    value: xAxisLabel,
                    position: "insideBottom" as const,
                    offset: -5,
                    style: { textAnchor: "middle" as const, fontSize: 12 },
                  },
                }
              : {})}
          />
          {yAxisFormatter && (
            <YAxis
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              tickFormatter={yAxisFormatter}
              domain={yAxisDomain}
              allowDecimals={allowDecimals}
              {...(yAxisLabel
                ? {
                    label: {
                      value: yAxisLabel,
                      angle: -90,
                      position: "insideLeft" as const,
                      style: { textAnchor: "middle" as const, fontSize: 12 },
                    },
                  }
                : {})}
            />
          )}
          <ChartTooltip
            cursor={{ stroke: "var(--border)", strokeWidth: 1 }}
            content={
              <ChartTooltipContent
                className={tooltipClassName}
                labelFormatter={tooltipLabelFormatter}
                formatter={tooltipFormatter}
              />
            }
          />
          {useDottedPattern && (
            <defs>
              <DottedBackgroundPattern config={effectiveConfig} />
            </defs>
          )}
          {dataKeys.map((dataKey) => {
            const itemConfig = effectiveConfig[dataKey];
            const color = itemConfig?.color || "var(--muted-foreground)";
            // Unique = solid, Playback = dotted + dashed (readable beyond hue).
            const isPlayback =
              dataKey.includes("_total_views") || dataKey === "total_views";
            const fill = useDottedPattern
              ? isPlayback
                ? `url(#dotted-background-pattern-${dataKey})`
                : color
              : color;
            const keyFillOpacity = isPlayback
              ? Math.max(0.18, fillOpacity * 0.75)
              : Math.min(0.45, fillOpacity * 1.2);
            const keyStrokeDasharray = isPlayback ? "5 3" : undefined;

            return (
              <Area
                key={dataKey}
                dataKey={dataKey}
                type={interpolationType}
                fill={fill}
                fillOpacity={keyFillOpacity}
                stroke={color}
                strokeWidth={strokeWidth}
                {...(keyStrokeDasharray
                  ? { strokeDasharray: keyStrokeDasharray }
                  : {})}
                dot={false}
                {...(stacked
                  ? { stackId: stackIds?.[dataKey] ?? stackId ?? "a" }
                  : {})}
                connectNulls={false}
              />
            );
          })}
        </AreaChart>
      </ChartContainer>
    </div>
  );
}
