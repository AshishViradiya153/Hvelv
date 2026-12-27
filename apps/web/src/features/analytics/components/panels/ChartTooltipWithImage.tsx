"use client";

import * as React from "react";

import type { Payload } from "@hvelv/ui/components/chart";
import { cn } from "@hvelv/ui/lib/utils";

import { useAnalyticsChartMessages } from "@/features/analytics/components/useAnalyticsChartMessages";
import { usePageImage } from "@/features/analytics/hooks/query/visits/usePageImage";
import { usePreloadAdjacentPages } from "@/features/analytics/hooks/query/visits/usePreloadAdjacentPages";
import { extractPageNumber } from "@/features/analytics/shared/utils/analytics.ts";
import { useOptionalOrg } from "@/features/organization";

export interface ChartTooltipImageProps {
  value: number | string;
  name: string;
  item: Payload<number | string, string>;
  index: number;
  payload: ReadonlyArray<Payload<number | string, string>>;
  organizationSlug: string | null | undefined;
  documentId: string | null | undefined;
  versionNumber?: number | null | undefined;
  showImage?: boolean | undefined;
  imageMaxWidth?: number | undefined;
  imageMaxHeight?: number | undefined;
  className?: string | undefined;
  children?: React.ReactNode | undefined;
  isImageDocument?: boolean | undefined;
}

export function ChartTooltipWithImage({
  value,
  name: _name,
  item,
  organizationSlug,
  documentId,
  versionNumber,
  showImage = true,
  imageMaxWidth = 200,
  imageMaxHeight = 280,
  className,
  children,
  isImageDocument = false,
}: ChartTooltipImageProps) {
  const messages = useAnalyticsChartMessages();
  void _name;
  const payloadPage = item.payload as { page?: string | undefined } | undefined;
  const pageLabel =
    typeof payloadPage?.page === "string"
      ? payloadPage.page
      : messages.pageFallback;
  const extractedPageNumber = extractPageNumber(pageLabel);
  let pageNumber =
    extractedPageNumber && extractedPageNumber !== pageLabel
      ? parseInt(extractedPageNumber, 10)
      : null;

  if (isImageDocument && (pageNumber === null || isNaN(pageNumber))) {
    pageNumber = 1;
  }

  const validVersionNumber = React.useMemo(() => {
    if (versionNumber === null || versionNumber === undefined) {
      return null;
    }
    const num =
      typeof versionNumber === "number"
        ? versionNumber
        : Number.parseInt(String(versionNumber), 10);
    return !isNaN(num) && num > 0 ? num : null;
  }, [versionNumber]);

  const org = useOptionalOrg();
  const organizationId = org?.organizationId;

  const shouldFetchImage =
    showImage &&
    (organizationSlug || organizationId) &&
    pageNumber !== null &&
    !isNaN(pageNumber) &&
    documentId &&
    pageNumber > 0;

  const { imageUrl, isPending: imageIsPending } = usePageImage({
    organizationSlug: shouldFetchImage ? organizationSlug : null,
    organizationId: shouldFetchImage ? organizationId : null,
    documentId: shouldFetchImage ? documentId : null,
    pageNumber: shouldFetchImage ? pageNumber : null,
    versionNumber: validVersionNumber,
    enabled: !!shouldFetchImage,
  });

  usePreloadAdjacentPages({
    organizationSlug,
    organizationId,
    documentId,
    pageNumber,
    versionNumber: validVersionNumber,
    imageUrl,
    isImageDocument,
  });

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {children || (
        <div className="flex flex-col gap-1">
          <span className="text-foreground text-sm font-medium">
            {pageLabel}
          </span>
          <span className="text-muted-foreground text-xs">
            {typeof value === "number" || typeof value === "string"
              ? value.toLocaleString()
              : String(value)}
          </span>
        </div>
      )}

      {showImage && (
        <div className="relative mt-1">
          {imageIsPending ? (
            <div
              className="bg-muted flex items-center justify-center rounded border"
              style={{
                width: imageMaxWidth,
                height: Math.min(imageMaxHeight, imageMaxWidth * 1.4),
              }}
            >
              <span className="text-muted-foreground text-xs">
                {messages.chartImageLoading}
              </span>
            </div>
          ) : imageUrl ? (
            <TooltipPreviewImage
              src={imageUrl}
              alt={messages.pagePreviewAlt(pageLabel)}
              maxWidth={imageMaxWidth}
              maxHeight={imageMaxHeight}
            />
          ) : pageNumber !== null && !isNaN(pageNumber) && pageNumber > 0 ? (
            <div
              className="bg-muted flex items-center justify-center rounded border"
              style={{
                width: imageMaxWidth,
                height: Math.min(imageMaxHeight, imageMaxWidth * 1.4),
              }}
            >
              <span className="text-muted-foreground text-xs">
                {messages.imageNotAvailable}
              </span>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

interface TooltipPreviewImageProps {
  src: string;
  alt: string;
  maxWidth: number;
  maxHeight: number;
}

function TooltipPreviewImage({
  src,
  alt,
  maxWidth,
  maxHeight,
}: TooltipPreviewImageProps) {
  const [size, setSize] = React.useState(() => ({
    width: maxWidth,
    height: Math.min(maxHeight, maxWidth * 1.4),
  }));

  const handleImageLoad = React.useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      const img = e.currentTarget;
      const naturalWidth = img.naturalWidth || maxWidth;
      const naturalHeight = img.naturalHeight || maxHeight;

      const aspect = naturalWidth > 0 ? naturalHeight / naturalWidth : 1;
      let width = maxWidth;
      let height = width * aspect;

      if (height > maxHeight) {
        height = maxHeight;
        width = aspect > 0 ? height / aspect : maxWidth;
      }

      setSize({
        width: Math.max(1, Math.floor(width)),
        height: Math.max(1, Math.floor(height)),
      });
    },
    [maxHeight, maxWidth],
  );

  return (
    <div
      className="relative overflow-hidden rounded border"
      style={{
        width: size.width,
        height: size.height,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- hosted thumbnail URL, not a static asset */}
      <img
        src={src}
        alt={alt}
        className="rounded object-contain"
        style={{
          width: size.width,
          height: size.height,
        }}
        loading="lazy"
        draggable={false}
        onLoad={handleImageLoad}
        onError={(e) => {
          const target = e.currentTarget;
          target.style.display = "none";
        }}
      />
    </div>
  );
}
