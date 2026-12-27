"use client";

import * as React from "react";
import type {
  NameType,
  Payload,
  ValueType,
} from "recharts/types/component/DefaultTooltipContent";

import { useRecharts } from "../lib/recharts";
import { cn } from "../lib/utils";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "./chart";

export interface HighlightBarChartRow {
  [key: string]: string | number | boolean | undefined;
}

export interface HighlightBarChartProps {
  readonly data: HighlightBarChartRow[];
  readonly config: ChartConfig;
  readonly dataKeys: string[];
  readonly xAxisKey: string;
  readonly xAxisFormatter?: ((value: string) => string) | undefined;
  readonly yAxisFormatter?: ((value: number) => string) | undefined;
  readonly xAxisLabel?: string | undefined;
  readonly yAxisLabel?: string | undefined;
  readonly className?: string | undefined;
  readonly onDataPointHover?:
    ((data: HighlightBarChartRow | null) => void) | undefined;
  readonly patternId?: string | undefined;
  readonly tooltipFormatter?:
    | ((
        value: number | string,
        name: string,
        item: Payload<number | string, string>,
        index: number,
        payload: ReadonlyArray<Payload<number | string, string>>,
      ) => React.ReactNode)
    | undefined;
  readonly showYAxis?: boolean | undefined;
  readonly yAxisDomain?: [number | string, number | string] | undefined;
  readonly isPlaceholder?: boolean | undefined;
  readonly stacked?: boolean | undefined;
}

const DottedBackgroundPattern = ({ id }: { id: string }) => {
  return (
    <pattern
      id={id}
      x="0"
      y="0"
      width="10"
      height="10"
      patternUnits="userSpaceOnUse"
    >
      <circle
        className="dark:text-muted/40 text-muted"
        cx="2"
        cy="2"
        r="1"
        fill="currentColor"
      />
    </pattern>
  );
};

export function HighlightBarChart({
  data,
  config,
  dataKeys: rawDataKeys,
  xAxisKey,
  xAxisFormatter,
  yAxisFormatter,
  xAxisLabel,
  yAxisLabel,
  className,
  onDataPointHover,
  patternId = "default-multiple-pattern-dots",
  tooltipFormatter,
  showYAxis = true,
  yAxisDomain,
  isPlaceholder = false,
  stacked = false,
}: HighlightBarChartProps) {
  const recharts = useRecharts();
  const [activeIndex, setActiveIndex] = React.useState<number | null>(null);

  const dataKeys = React.useMemo(() => {
    if (!stacked) {
      return rawDataKeys;
    }
    return rawDataKeys;
  }, [rawDataKeys, stacked]);

  const handleMouseLeave = React.useCallback(() => {
    setActiveIndex(null);
    onDataPointHover?.(null);
  }, [onDataPointHover]);

  const handleCellMouseEnter = React.useCallback(
    (index: number) => {
      setActiveIndex(index);
      onDataPointHover?.(data[index] ?? null);
    },
    [data, onDataPointHover],
  );

  const cellConfigs = React.useMemo(() => {
    return data.map((item, index) => {
      const configs: Record<string, { hasValue: boolean; value: number }> = {};
      dataKeys.forEach((dataKey) => {
        const value = item[dataKey];
        const hasValue =
          typeof value === "number" && !Number.isNaN(value) && value > 0;
        configs[dataKey] = {
          hasValue,
          value: hasValue ? value : 0,
        };
      });
      return { index, configs };
    });
  }, [data, dataKeys]);

  if (!recharts) {
    return <div className={cn("h-full w-full overflow-visible", className)} />;
  }

  const { Bar, BarChart, Cell, XAxis, YAxis } = recharts;

  if (data.length === 0) {
    return (
      <div className={cn("h-full w-full overflow-visible", className)}>
        <ChartContainer
          config={config}
          className="aspect-auto! h-full w-full [&>div]:flex! [&>div]:h-full! [&>div]:w-full! [&>div]:overflow-visible!"
        >
          <BarChart
            accessibilityLayer
            data={[]}
            margin={{
              top: 5,
              right: 10,
              bottom: 5,
              left: showYAxis ? 0 : -10,
            }}
          >
            <XAxis dataKey={xAxisKey} />
            {showYAxis && <YAxis />}
          </BarChart>
        </ChartContainer>
      </div>
    );
  }

  return (
    <div className={cn("h-full w-full overflow-visible", className)}>
      <ChartContainer
        config={config}
        className="aspect-auto! h-full w-full [&>div]:flex! [&>div]:h-full! [&>div]:w-full! [&>div]:overflow-visible!"
      >
        <BarChart
          accessibilityLayer
          data={data}
          onMouseLeave={handleMouseLeave}
          margin={{
            top: 5,
            right: 10,
            bottom: xAxisLabel ? 8 : 5,
            left: showYAxis ? 0 : -10,
          }}
        >
          <defs>
            <DottedBackgroundPattern id={patternId} />
          </defs>
          <rect
            x="0"
            y="0"
            width="100%"
            height="85%"
            fill={`url(#${patternId})`}
          />
          <XAxis
            dataKey={xAxisKey}
            tickLine={false}
            tickMargin={10}
            axisLine={false}
            tickFormatter={xAxisFormatter || ((value: string) => value)}
            tick={{ fontSize: 11 }}
            angle={0}
            textAnchor="middle"
            height={40}
            interval={data.length > 20 ? "preserveStartEnd" : 0}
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
          {showYAxis && (
            <YAxis
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              tickFormatter={
                yAxisFormatter || ((value: number) => String(value))
              }
              width={55}
              tick={{ fontSize: 11 }}
              domain={yAxisDomain || ["dataMin", "auto"]}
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
            cursor={false}
            active={activeIndex !== null}
            content={(props) => {
              const active = props.active;
              const label = props.label;
              const rawPayload: unknown = props.payload;
              const payload = (
                Array.isArray(rawPayload) ? rawPayload : []
              ) as Payload<ValueType, NameType>[];

              return (
                <ChartTooltipContent
                  active={active}
                  label={label}
                  payload={payload}
                  indicator="dashed"
                  formatter={tooltipFormatter}
                />
              );
            }}
          />
          {(() => {
            return dataKeys.map((dataKey, index) => {
              const getRadius = (): [number, number, number, number] => {
                if (!stacked) {
                  return [4, 4, 0, 0];
                }

                const hasData = data.some((item) => {
                  const value = item[dataKey];
                  return (
                    typeof value === "number" &&
                    !Number.isNaN(value) &&
                    value > 0
                  );
                });

                if (!hasData) {
                  return [0, 0, 0, 0];
                }

                const isBottom = index === 0;
                const isTop = index === dataKeys.length - 1;

                if (isBottom && isTop) {
                  return [4, 4, 4, 4];
                }
                if (isBottom) {
                  return [0, 0, 4, 4]; // radius order: [bl, br, tr, tl]
                }
                if (isTop) {
                  return [4, 4, 0, 0];
                }
                return [0, 0, 0, 0];
              };

              return (
                <Bar
                  key={dataKey}
                  dataKey={dataKey}
                  fill={`var(--color-${dataKey})`}
                  radius={getRadius()}
                  {...(data.length > 30 ? {} : { barSize: 40 })}
                  overflow="visible"
                  {...(stacked ? { stackId: "stack" } : {})}
                >
                  {cellConfigs.map(({ index, configs }) => {
                    const cellConfig = configs[dataKey] ?? {
                      hasValue: false,
                      value: 0,
                    };
                    const { hasValue } = cellConfig;
                    const isActive = activeIndex === index;
                    const isHighlighted = activeIndex !== null && isActive;
                    const item = data[index];

                    const isPlaceholderCell =
                      isPlaceholder ||
                      (item &&
                        typeof item["_isPlaceholder"] === "boolean" &&
                        item["_isPlaceholder"]);
                    const baseOpacity = isPlaceholderCell ? 0.4 : 1;
                    const hoverOpacity = isPlaceholderCell ? 0.6 : 1;

                    // Hairline borders separate stacked segments; the bottom
                    // segment (index 0) has nothing above it to separate from.
                    const isStackedSegment = stacked && hasValue && index > 0;
                    const strokeColor = stacked
                      ? isHighlighted && hasValue
                        ? `var(--color-${dataKey})`
                        : isStackedSegment
                          ? "oklch(0.5 0 0 / 0.2)" // Semi-transparent gray - visible in both light and dark modes
                          : "transparent"
                      : isHighlighted && hasValue
                        ? `var(--color-${dataKey})`
                        : "transparent";

                    return (
                      <Cell
                        key={`cell-${dataKey}-${index}`}
                        fillOpacity={
                          !hasValue
                            ? 0
                            : activeIndex === null
                              ? baseOpacity
                              : isActive
                                ? hoverOpacity
                                : 0.3
                        }
                        stroke={strokeColor}
                        strokeWidth={
                          stacked && isStackedSegment && !isHighlighted
                            ? 1
                            : isHighlighted && hasValue
                              ? 2
                              : 0
                        }
                        strokeDasharray={isPlaceholderCell ? "4 4" : undefined}
                        onMouseEnter={() =>
                          hasValue && handleCellMouseEnter(index)
                        }
                        className={cn(
                          "transition-all duration-200 ease-in-out",
                          isPlaceholderCell && "opacity-60",
                        )}
                      />
                    );
                  })}
                </Bar>
              );
            });
          })()}
        </BarChart>
      </ChartContainer>
    </div>
  );
}
