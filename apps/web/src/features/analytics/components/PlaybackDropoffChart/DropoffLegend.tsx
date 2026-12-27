"use client";

import { useLingui } from "@lingui/react/macro";

import type { ChartConfig } from "@hvelv/ui/components/chart";

interface DropoffLegendProps {
  chartConfig: ChartConfig;
  versionNumbers: number[];
}

export function DropoffLegend({
  chartConfig,
  versionNumbers,
}: DropoffLegendProps) {
  const { t } = useLingui();
  const hasMultipleVersions = versionNumbers.length > 1;
  const uniqueLabel = hasMultipleVersions ? t`Unique` : t`Unique Viewers`;
  const playbackLabel = hasMultipleVersions ? t`Playback` : t`Playback Count`;

  return (
    <div className="text-muted-foreground mt-2 flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-sm">
      {versionNumbers.map((versionNumber) => (
        <div key={versionNumber} className="flex items-center gap-4">
          {versionNumbers.length > 1 && (
            <span className="text-foreground font-medium">
              v{versionNumber}
            </span>
          )}
          <div className="flex items-center gap-2">
            <div
              className="h-3 w-3 rounded-full border border-white/20 shadow-sm"
              style={{
                backgroundColor:
                  chartConfig[`v${versionNumber}_unique_views`]?.color ||
                  "var(--muted-foreground)",
              }}
            />
            <span>{uniqueLabel}</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              className="h-3 w-3 rounded-sm border border-dashed border-white/30"
              style={{
                backgroundColor:
                  chartConfig[`v${versionNumber}_total_views`]?.color ||
                  "var(--muted-foreground)",
                backgroundImage:
                  "radial-gradient(circle at 1.5px 1.5px, rgba(255,255,255,0.35) 1px, transparent 0)",
                backgroundSize: "4px 4px",
              }}
            />
            <span>{playbackLabel}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
