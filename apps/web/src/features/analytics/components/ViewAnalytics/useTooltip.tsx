"use client";

import { useCallback, type ReactNode } from "react";

import type { Payload } from "@hvelv/ui/components/chart";

import { ChartTooltipWithImage } from "@/features/analytics/components/panels/ChartTooltipWithImage";
import {
  formatDurationSeconds,
  parseDurationToSeconds,
  type DocumentTypeFlags,
} from "@/features/analytics/shared/utils/analytics.ts";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import type { ChartPayload } from "./useChartData";

export type TooltipFormatter = (
  value: unknown,
  name: string,
  item: Payload<number | string, string>,
  index: number,
  payload: ReadonlyArray<Payload<number | string, string>>,
) => ReactNode;

export interface TooltipOptions {
  chartRows: ChartPayload;
  documentTypeFlags: DocumentTypeFlags;
  organizationSlug?: string | null | undefined;
  documentId?: string | null | undefined;
}

export function useTooltip({
  chartRows,
  documentTypeFlags,
  organizationSlug,
  documentId,
}: TooltipOptions): TooltipFormatter {
  const messages = useAnalyticsChartMessages();

  return useCallback(
    (
      value: unknown,
      name: string,
      item: Payload<number | string, string>,
      index: number,
      payload: ReadonlyArray<Payload<number | string, string>>,
    ) => {
      if (chartRows.isPlaceholder) {
        return (
          <div className="flex flex-col gap-1">
            <span className="text-muted-foreground text-xs">
              {messages.placeholderHint}
            </span>
            <span className="text-muted-foreground text-xs">
              {messages.loadedHint}
            </span>
          </div>
        );
      }

      const payloadPage = item.payload as
        { page?: string | undefined } | undefined;
      const pageLabel =
        typeof payloadPage?.page === "string"
          ? payloadPage.page
          : messages.pageFallback;
      const displayValue: string | number =
        typeof value === "string" || typeof value === "number"
          ? value
          : String(value);
      const seconds = parseDurationToSeconds(displayValue);

      const shouldShowImage = !!(
        organizationSlug &&
        documentId &&
        !documentTypeFlags.isSpreadsheet &&
        !documentTypeFlags.isNotion &&
        !documentTypeFlags.isAudioOrVideo
      );

      return (
        <ChartTooltipWithImage
          value={displayValue}
          name={name}
          item={item}
          index={index}
          payload={payload}
          organizationSlug={organizationSlug}
          documentId={documentId}
          versionNumber={chartRows.versionNumber}
          showImage={shouldShowImage}
          isImageDocument={documentTypeFlags.isImage}
        >
          <div className="flex flex-col gap-1">
            <span className="text-foreground text-sm font-medium">
              {pageLabel}
            </span>
            <span className="text-muted-foreground text-xs">
              {formatDurationSeconds(seconds)}
            </span>
          </div>
        </ChartTooltipWithImage>
      );
    },
    [
      chartRows.isPlaceholder,
      chartRows.versionNumber,
      documentTypeFlags,
      organizationSlug,
      documentId,
      messages.placeholderHint,
      messages.loadedHint,
      messages.pageFallback,
    ],
  );
}
