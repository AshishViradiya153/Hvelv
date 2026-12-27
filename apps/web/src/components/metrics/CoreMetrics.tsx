"use client";

import { useLingui } from "@lingui/react/macro";

import { cn } from "@hvelv/ui/lib/utils";

import {
  StatMetricCard,
  StatMetricGrid,
  type StatMetricKind,
} from "@/components/metrics/StatMetricCard";

export interface CoreMetric {
  kind: StatMetricKind;
  label: string;
  value: string | number;
  tooltip: string;
}

function formatMetricValue(value: string | number): string {
  return typeof value === "number" ? value.toLocaleString() : value;
}

const SKELETON_KINDS: StatMetricKind[] = [
  "views",
  "completion",
  "duration",
  "totalTime",
];

interface CoreMetricsProps {
  metrics: CoreMetric[];
  isLoading?: boolean | undefined;
  className?: string | undefined;
  /** Override the card grid columns, e.g. for a two-metric click panel. */
  gridClassName?: string | undefined;
  /** Section heading; null renders the grid without the default title. */
  heading?: string | null | undefined;
  /** Caveat under the grid, e.g. when the underlying scope was capped. */
  note?: string | undefined;
}

export function CoreMetrics({
  metrics,
  isLoading = false,
  className,
  gridClassName,
  heading,
  note,
}: CoreMetricsProps) {
  const { t } = useLingui();
  const placeholderCount = metrics.length || 4;
  const skeletonKinds = Array.from(
    { length: placeholderCount },
    (_, index) => metrics[index]?.kind ?? SKELETON_KINDS[index % 4] ?? "views",
  );

  return (
    <section className={cn("min-w-0 space-y-3", className)}>
      {heading === null ? null : (
        <h3 className="text-foreground leading-none font-semibold">
          {heading ?? t`Core Metrics`}
        </h3>
      )}
      <StatMetricGrid
        gridClassName={
          gridClassName ??
          (metrics.length > 4
            ? "sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-5"
            : undefined)
        }
      >
        {isLoading
          ? skeletonKinds.map((kind, index) => (
              <StatMetricCard
                key={`skeleton-${kind}-${index}`}
                kind={kind}
                label={metrics[index]?.label ?? ""}
                isLoading
              />
            ))
          : metrics.map((metric) => (
              <StatMetricCard
                key={metric.label}
                kind={metric.kind}
                label={metric.label}
                value={formatMetricValue(metric.value)}
                tooltip={metric.tooltip}
              />
            ))}
      </StatMetricGrid>
      {note ? <p className="text-muted-foreground text-xs">{note}</p> : null}
    </section>
  );
}
