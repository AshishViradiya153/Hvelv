"use client";

import { useCallback } from "react";

import type { Payload } from "@hvelv/ui/components/chart";

import { ChartTooltipWithImage } from "@/features/analytics/components/panels/ChartTooltipWithImage";
import {
  formatDurationSeconds,
  pageLabelFromTooltip,
  parseDurationToSeconds,
  type DocumentTypeFlags,
} from "@/features/analytics/shared/utils/analytics.ts";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import { isPageUnmeasured } from "./pageObservations";
import type { ChartPayload } from "./useChartData";

interface TooltipFormatterOptions {
  organizationSlug: string;
  documentId: string;
  documentTypeFlags: DocumentTypeFlags;
  chartRows: ChartPayload;
  chartColors: readonly string[];
}

export function useTooltipFormatter({
  organizationSlug,
  documentId,
  documentTypeFlags,
  chartRows,
  chartColors,
}: TooltipFormatterOptions) {
  const messages = useAnalyticsChartMessages();

  const tooltipFormatter = useCallback(
    function renderTooltip(
      value: unknown,
      name: string,
      item: Payload<number | string, string>,
      index: number,
      payload: ReadonlyArray<Payload<number | string, string>>,
    ) {
      const pageLabel = pageLabelFromTooltip(
        item.payload,
        messages.pageFallback,
      );
      const displayValue: string | number =
        typeof value === "string" || typeof value === "number"
          ? value
          : String(value);

      const shouldShowImage = Boolean(
        organizationSlug &&
        documentId &&
        !documentTypeFlags.isSpreadsheet &&
        !documentTypeFlags.isNotion &&
        !documentTypeFlags.isAudioOrVideo,
      );

      let versionNumber: number | null = null;
      if (name && typeof name === "string") {
        const match = name.match(/^v(\d+)$/);
        if (match?.[1]) {
          const parsed = Number.parseInt(match[1], 10);
          if (!isNaN(parsed) && parsed > 0) {
            versionNumber = parsed;
          }
        }
      }

      if (chartRows.isPlaceholder) {
        return (
          <ChartTooltipWithImage
            value={displayValue}
            name={name}
            item={item}
            index={index}
            payload={payload}
            organizationSlug={shouldShowImage ? organizationSlug : null}
            documentId={shouldShowImage ? documentId : null}
            versionNumber={versionNumber}
            showImage={shouldShowImage}
            isImageDocument={documentTypeFlags.isImage}
          >
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-4">
                <span className="text-foreground text-sm font-medium">
                  {pageLabel}
                </span>
                <span className="text-muted-foreground text-xs">
                  {chartRows.showSelectMessage
                    ? messages.selectVersion
                    : chartRows.isError || chartRows.hasNoMeasuredData
                      ? messages.noData
                      : messages.loading}
                </span>
              </div>
              <span className="text-muted-foreground text-xs">
                {chartRows.showSelectMessage
                  ? messages.chooseVersionAbove
                  : chartRows.isError || chartRows.hasNoMeasuredData
                    ? messages.noViewsForVersion
                    : messages.loadedHint}
              </span>
            </div>
          </ChartTooltipWithImage>
        );
      }

      const isMeasured =
        versionNumber !== null &&
        chartRows.measuredVersions?.includes(versionNumber);

      const seconds = parseDurationToSeconds(displayValue);

      const formattedTime = formatDurationSeconds(seconds);
      const versionLabel = name || messages.duration;

      const dataKeyIndex = chartRows.dataKeys.indexOf(name || "");
      const versionColor =
        dataKeyIndex >= 0 && dataKeyIndex < chartColors.length
          ? chartColors[dataKeyIndex]
          : "var(--muted-foreground)";

      if (
        !isMeasured ||
        isPageUnmeasured(chartRows.unmeasured, pageLabel, versionNumber)
      ) {
        return (
          <ChartTooltipWithImage
            value={displayValue}
            name={name}
            item={item}
            index={index}
            payload={payload}
            organizationSlug={shouldShowImage ? organizationSlug : null}
            documentId={shouldShowImage ? documentId : null}
            versionNumber={versionNumber}
            showImage={shouldShowImage}
            isImageDocument={documentTypeFlags.isImage}
          >
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span
                    className="border-border size-2.5 shrink-0 rounded-sm border"
                    style={{ backgroundColor: versionColor }}
                  />
                  <span className="text-foreground text-sm font-medium">
                    {versionLabel}
                  </span>
                </div>
                <span className="text-muted-foreground text-xs">
                  {messages.noViews}
                </span>
              </div>
              <span className="text-muted-foreground text-xs">{pageLabel}</span>
            </div>
          </ChartTooltipWithImage>
        );
      }

      return (
        <ChartTooltipWithImage
          value={displayValue}
          name={name}
          item={item}
          index={index}
          payload={payload}
          organizationSlug={shouldShowImage ? organizationSlug : null}
          documentId={shouldShowImage ? documentId : null}
          versionNumber={versionNumber}
          showImage={shouldShowImage}
          isImageDocument={documentTypeFlags.isImage}
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className="border-border size-2.5 shrink-0 rounded-sm border"
                  style={{ backgroundColor: versionColor }}
                />
                <span className="text-foreground text-sm font-medium">
                  {versionLabel}
                </span>
              </div>
              <span className="text-foreground font-mono text-sm font-medium tabular-nums">
                {formattedTime}
              </span>
            </div>
            <span className="text-muted-foreground text-xs">{pageLabel}</span>
          </div>
        </ChartTooltipWithImage>
      );
    },
    [
      chartRows.isPlaceholder,
      chartRows.showSelectMessage,
      chartRows.isError,
      chartRows.hasNoMeasuredData,
      chartRows.measuredVersions,
      chartRows.unmeasured,
      chartRows.dataKeys,
      chartColors,
      organizationSlug,
      documentId,
      documentTypeFlags,
      messages,
    ],
  );

  return tooltipFormatter;
}
