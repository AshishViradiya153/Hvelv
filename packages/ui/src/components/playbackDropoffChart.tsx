"use client";

import { AreaChartComponent, type AreaChartProps } from "./dottedPatternChart";

export type DropoffAreaChartProps = Omit<
  AreaChartProps,
  "useDottedPattern" | "stacked" | "stackId" | "stackIds"
> & {
  isPlaceholder?: boolean | undefined;
};

export function DropoffAreaChart({
  isPlaceholder,
  dataKeys,
  ...props
}: DropoffAreaChartProps) {
  const stackIds = Object.fromEntries(
    dataKeys.map((dataKey) => {
      const versionMatch = dataKey.match(/^v(\d+)_/);
      return [dataKey, versionMatch ? `v${versionMatch[1]}` : "a"];
    }),
  );
  return (
    <AreaChartComponent
      {...props}
      dataKeys={dataKeys}
      useDottedPattern={true}
      stacked={true}
      stackIds={stackIds}
      fillOpacity={0.3}
      strokeWidth={2}
      allowDecimals={false}
      isPlaceholder={isPlaceholder}
      interpolationType="stepAfter"
    />
  );
}
