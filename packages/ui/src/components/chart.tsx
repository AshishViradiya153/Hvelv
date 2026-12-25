"use client";

import * as React from "react";
import type * as RechartsPrimitive from "recharts";
import type {
  NameType,
  Payload,
  ValueType,
} from "recharts/types/component/DefaultTooltipContent";

import { useRecharts } from "../lib/recharts";
import { cn } from "../lib/utils";

export type { Payload } from "recharts/types/component/DefaultTooltipContent";

const THEMES = { light: "", dark: ".dark" } as const;

export type ChartConfig = {
  [k in string]: {
    label?: React.ReactNode | undefined;
    icon?: React.ComponentType | undefined;
  } & (
    | { color?: string | undefined; theme?: undefined }
    | { color?: undefined; theme: Record<keyof typeof THEMES, string> }
  );
};

type ChartContextProps = {
  readonly config: ChartConfig;
};

export type CustomTooltipProps = {
  readonly active?: boolean | undefined;
  readonly payload?: Payload<ValueType, NameType>[] | undefined;
  readonly label?: string | number | undefined;
  readonly className?: string | undefined;
  readonly hideLabel?: boolean | undefined;
  readonly hideIndicator?: boolean | undefined;
  readonly indicator?: "line" | "dot" | "dashed" | undefined;
  readonly nameKey?: string | undefined;
  readonly labelKey?: string | undefined;
  readonly labelFormatter?:
    | ((
        label: string | number | undefined,
        payload: Payload<ValueType, NameType>[] | undefined,
      ) => React.ReactNode)
    | undefined;
  readonly formatter?:
    | ((
        value: number | string,
        name: string,
        item: Payload<number | string, string>,
        index: number,
        payload: ReadonlyArray<Payload<number | string, string>>,
      ) => React.ReactNode)
    | undefined;
  readonly labelClassName?: string | undefined;
  readonly color?: string | undefined;
};

const ChartContext = React.createContext<ChartContextProps | null>(null);

function useChart() {
  const context = React.useContext(ChartContext);
  if (!context) {
    throw new Error("useChart must be used within a <ChartContainer />");
  }
  return context;
}

function ChartContainer({
  id,
  className,
  children,
  config,
  ...props
}: React.ComponentProps<"div"> & {
  config: ChartConfig;
  children: React.ComponentProps<
    typeof RechartsPrimitive.ResponsiveContainer
  >["children"];
}) {
  const recharts = useRecharts();
  const uniqueId = React.useId();
  const chartId = `chart-${(id || uniqueId).replace(/[^\w-]/g, "")}`;
  const contextValue = React.useMemo(() => ({ config }), [config]);

  return (
    <ChartContext.Provider value={contextValue}>
      <div
        role="img"
        aria-label="Chart"
        data-slot="chart"
        data-chart={chartId}
        className={cn(
          "[&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/50 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-polar-grid_[stroke='#ccc']]:stroke-border [&_.recharts-radial-bar-background-sector]:fill-muted [&_.recharts-rectangle.recharts-tooltip-cursor]:fill-muted [&_.recharts-reference-line_[stroke='#ccc']]:stroke-border flex aspect-video justify-center text-xs [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-hidden [&_.recharts-sector]:outline-hidden [&_.recharts-sector[stroke='#fff']]:stroke-transparent [&_.recharts-surface]:outline-hidden",
          className,
        )}
        {...props}
      >
        <ChartStyle id={chartId} config={config} />

        {recharts ? (
          <recharts.ResponsiveContainer
            initialDimension={{ width: 320, height: 200 }}
          >
            {children}
          </recharts.ResponsiveContainer>
        ) : null}
      </div>
    </ChartContext.Provider>
  );
}

const SAFE_CHART_KEY = /^[\w-]+$/;
const SAFE_CHART_COLOR =
  /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]+|[\w-]+\([\w\s.,%/-]*\))$/;

const ChartStyle = ({ id, config }: { id: string; config: ChartConfig }) => {
  const colorConfig = Object.entries(config).filter(
    ([key, config]) =>
      SAFE_CHART_KEY.test(key) && (config.theme || config.color),
  );

  if (!colorConfig.length) {
    return null;
  }

  return (
    <style
      dangerouslySetInnerHTML={{
        __html: Object.entries(THEMES)
          .map(
            ([theme, prefix]) => `
            ${prefix} [data-chart=${id}] {
            ${colorConfig
              .map(([key, itemConfig]) => {
                const color =
                  itemConfig.theme?.[theme as keyof typeof itemConfig.theme] ||
                  itemConfig.color;

                return color && SAFE_CHART_COLOR.test(color)
                  ? `  --color-${key}: ${color};`
                  : null;
              })
              .join("\n")}
            }
            `,
          )
          .join("\n"),
      }}
    />
  );
};

function ChartTooltip(
  props: React.ComponentProps<typeof RechartsPrimitive.Tooltip>,
) {
  const recharts = useRecharts();
  if (!recharts) {
    return null;
  }
  return <recharts.Tooltip {...props} />;
}

function ChartTooltipContent({
  active,
  payload,
  label,
  className,
  indicator = "dot",
  hideLabel = false,
  hideIndicator = false,
  labelFormatter,
  formatter,
  labelClassName,
  color,
  nameKey,
  labelKey,
}: CustomTooltipProps) {
  const { config } = useChart();

  const tooltipLabel = React.useMemo(() => {
    if (!active || !payload?.length) {
      return null;
    }

    if (hideLabel || !payload.length) {
      return null;
    }

    const [item] = payload;
    const key = String(labelKey || item?.dataKey || item?.name || "value");
    const itemConfig = getPayloadConfig(config, item, key);

    const value = (() => {
      const resolvedLabel =
        !labelKey && typeof label === "string"
          ? (config[label]?.label ?? label)
          : itemConfig?.label;

      return typeof resolvedLabel === "string" ||
        typeof resolvedLabel === "number"
        ? resolvedLabel
        : undefined;
    })();

    if (labelFormatter) {
      return (
        <div className={cn("font-medium", labelClassName)}>
          {labelFormatter(label, payload)}
        </div>
      );
    }

    if (!value) {
      return null;
    }

    return <div className={cn("font-medium", labelClassName)}>{value}</div>;
  }, [
    active,
    label,
    labelFormatter,
    payload,
    hideLabel,
    labelClassName,
    config,
    labelKey,
  ]);

  if (!active || !payload?.length) {
    return null;
  }

  const nestLabel = payload.length === 1 && indicator !== "dot";

  return (
    <div
      className={cn(
        "border-border/50 bg-background grid min-w-32 items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs shadow-xl",
        className,
      )}
    >
      {!nestLabel ? tooltipLabel : null}

      <div className="grid gap-1.5">
        {payload.map((item, index) => {
          const key = String(nameKey || item.name || item.dataKey || "value");
          const itemConfig = getPayloadConfig(config, item, key);

          const payloadRecord: unknown = item.payload;
          const payloadFill =
            typeof payloadRecord === "object" &&
            payloadRecord !== null &&
            "fill" in payloadRecord &&
            typeof payloadRecord.fill === "string"
              ? payloadRecord.fill
              : undefined;
          const indicatorColor = color || payloadFill || item.color;

          const reactKey =
            typeof item.dataKey === "string" || typeof item.dataKey === "number"
              ? item.dataKey
              : key;

          return (
            <div
              key={reactKey}
              className={cn(
                "[&>svg]:text-muted-foreground flex w-full flex-wrap items-stretch gap-2 [&>svg]:h-2.5 [&>svg]:w-2.5",
                indicator === "dot" && "items-center",
              )}
            >
              {formatter &&
              item.value !== undefined &&
              item.name &&
              (typeof item.value === "number" ||
                typeof item.value === "string") ? (
                formatter(
                  item.value,
                  typeof item.name === "string" ? item.name : String(item.name),
                  item as Payload<number | string, string>,
                  index,
                  item.payload as ReadonlyArray<
                    Payload<number | string, string>
                  >,
                )
              ) : (
                <>
                  {itemConfig?.icon ? (
                    <itemConfig.icon />
                  ) : (
                    !hideIndicator && (
                      <div
                        className={cn(
                          "shrink-0 rounded-[2px] border-(--color-border) bg-(--color-bg)",
                          {
                            "h-2.5 w-2.5": indicator === "dot",
                            "w-1": indicator === "line",
                            "w-0 border-[1.5px] border-dashed bg-transparent":
                              indicator === "dashed",
                            "my-0.5": nestLabel && indicator === "dashed",
                          },
                        )}
                        style={
                          {
                            "--color-bg": indicatorColor,
                            "--color-border": indicatorColor,
                          } as React.CSSProperties
                        }
                      />
                    )
                  )}

                  <div
                    className={cn(
                      "flex flex-1 justify-between leading-none",
                      nestLabel ? "items-end" : "items-center",
                    )}
                  >
                    <div className="grid gap-1.5">
                      {nestLabel ? tooltipLabel : null}

                      <span className="text-muted-foreground">
                        {itemConfig?.label || item.name}
                      </span>
                    </div>

                    {item.value && (
                      <span className="text-foreground font-mono font-medium tabular-nums">
                        {item.value.toLocaleString()}
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function getPayloadConfig(config: ChartConfig, payload: unknown, key: string) {
  if (typeof payload !== "object" || payload === null) {
    return undefined;
  }

  const innerPayload =
    "payload" in payload &&
    typeof payload.payload === "object" &&
    payload.payload !== null
      ? payload.payload
      : undefined;

  let configLabelKey: string = key;

  if (
    key in payload &&
    typeof payload[key as keyof typeof payload] === "string"
  ) {
    configLabelKey = payload[key as keyof typeof payload];
  } else if (
    innerPayload &&
    key in innerPayload &&
    typeof innerPayload[key as keyof typeof innerPayload] === "string"
  ) {
    configLabelKey = innerPayload[key as keyof typeof innerPayload];
  }

  return configLabelKey in config ? config[configLabelKey] : config[key];
}

export { ChartContainer, ChartStyle, ChartTooltip, ChartTooltipContent };
