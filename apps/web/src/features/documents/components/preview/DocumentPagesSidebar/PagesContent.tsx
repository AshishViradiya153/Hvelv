"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import Image from "next/image";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { cn } from "@hvelv/ui/lib/utils";

import type { useAgreementPages } from "@/features/agreements";
import { useDelayedSkeleton } from "@/features/viewer";

type AgreementPage = ReturnType<typeof useAgreementPages>["pages"][number];

interface PagesContentProps {
  documentHasPages: boolean;
  pageCount: number | null;
  pages: AgreementPage[];
  loadedPageNumbers: Set<number>;
  setLoadedPageNumbers: Dispatch<SetStateAction<Set<number>>>;
  documentName: string;
  isLoading: boolean;
  accessReady?: boolean | undefined;
  accessError?: Error | null | undefined;
  isAccessLoading?: boolean | undefined;
  isWaitingForAccess?: boolean | undefined;
  onRetryAccess?: (() => void) | undefined;
}

const INITIAL_RENDERED_PAGES = 8;
const RENDER_PAGES_BATCH = 8;

function DelayedPageLoadingOverlay({
  isWaiting,
  pageNumber,
}: {
  isWaiting: boolean;
  pageNumber: number;
}) {
  const show = useDelayedSkeleton(isWaiting);
  if (!show) return null;
  return (
    <div className="text-muted-foreground bg-muted/50 absolute inset-0 z-10 flex items-center justify-center text-sm">
      <Trans>Loading page {pageNumber}…</Trans>
    </div>
  );
}

/** Page images only - the agreement is read, never filled here. */
export function PagesContent({
  documentHasPages,
  pageCount,
  pages,
  loadedPageNumbers,
  setLoadedPageNumbers,
  documentName,
  isLoading,
  accessReady = true,
  accessError = null,
  isAccessLoading = false,
  isWaitingForAccess = false,
  onRetryAccess,
}: PagesContentProps) {
  const { t } = useLingui();
  const [failedPages, setFailedPages] = useState<ReadonlySet<number>>(
    () => new Set(),
  );
  const [retryTicks, setRetryTicks] = useState<
    Readonly<Record<number, number>>
  >({});

  const retryPage = (pageNumber: number) => {
    setFailedPages((prev) => {
      const next = new Set(prev);
      next.delete(pageNumber);
      return next;
    });
    setLoadedPageNumbers((prev) => {
      const next = new Set(prev);
      next.delete(pageNumber);
      return next;
    });
    // Per-page tick: retrying one page must not remount every page image.
    setRetryTicks((prev) => ({
      ...prev,
      [pageNumber]: (prev[pageNumber] ?? 0) + 1,
    }));
  };

  const pagesByPageNumber = useMemo(
    () => new Map(pages.map((p) => [p.pageNumber, p])),
    [pages],
  );
  const allPageNumbers = useMemo(
    () =>
      pageCount
        ? Array.from({ length: pageCount }, (_, i) => i + 1)
        : pages.map((p) => p.pageNumber),
    [pageCount, pages],
  );

  const [renderedCount, setRenderedCount] = useState(INITIAL_RENDERED_PAGES);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const hasMoreToRender = renderedCount < allPageNumbers.length;
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMoreToRender) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRenderedCount((count) =>
            Math.min(count + RENDER_PAGES_BATCH, allPageNumbers.length),
          );
        }
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [allPageNumbers.length, hasMoreToRender]);
  const renderedPageNumbers = allPageNumbers.slice(0, renderedCount);

  if (!accessReady) {
    const isWaiting = isAccessLoading || isWaitingForAccess;
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          {accessError ? (
            <>
              <p className="text-muted-foreground text-sm font-medium">
                {t`Unable to load agreement`}
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                {t`We couldn't load the agreement preview. Check your connection and try again.`}
              </p>
              {onRetryAccess ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  text={t`Retry`}
                  onClick={onRetryAccess}
                />
              ) : null}
            </>
          ) : isWaiting ? (
            <p className="text-muted-foreground text-sm">{t`Loading agreement…`}</p>
          ) : (
            <>
              <p className="text-muted-foreground text-sm font-medium">
                {t`Agreement preview unavailable`}
              </p>
              {onRetryAccess ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  text={t`Retry`}
                  onClick={onRetryAccess}
                />
              ) : null}
            </>
          )}
        </div>
      </div>
    );
  }

  const isReady = documentHasPages || pages.length > 0;

  if (!isReady) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          {isLoading ? (
            t`Loading pages…`
          ) : (
            <>
              <p className="text-muted-foreground text-sm font-medium">
                {t`No pages available`}
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                {t`This document does not have any pages to display.`}
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full" style={{ maxWidth: "560px" }}>
      <div className="flex flex-col gap-2">
        {renderedPageNumbers.map((pageNumber) => {
          const page = pagesByPageNumber.get(pageNumber);
          const isUrlLoaded = loadedPageNumbers.has(pageNumber);

          return (
            <div
              key={pageNumber}
              className="border-border bg-muted relative overflow-hidden rounded-md border"
              data-agreement-page="true"
              data-page-number={pageNumber}
            >
              {failedPages.has(pageNumber) ? (
                <div className="bg-muted flex aspect-3/4 w-full flex-col items-center justify-center gap-3 p-4 text-center">
                  <p className="text-muted-foreground text-sm">
                    {t`Couldn't load page ${pageNumber}`}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    text={t`Retry`}
                    onClick={() => retryPage(pageNumber)}
                  />
                </div>
              ) : !page ? (
                <div className="bg-muted flex aspect-3/4 w-full items-center justify-center">
                  <div className="text-muted-foreground text-sm">
                    {t`Loading page ${pageNumber}…`}
                  </div>
                </div>
              ) : page.url ? (
                <>
                  <DelayedPageLoadingOverlay
                    isWaiting={!isUrlLoaded}
                    pageNumber={pageNumber}
                  />
                  <Image
                    key={`${page.url}:${retryTicks[pageNumber] ?? 0}`}
                    src={page.url}
                    alt={t`Page ${pageNumber} of ${documentName}`}
                    width={1200}
                    height={1600}
                    preload={pageNumber === 1}
                    className={cn(
                      "h-auto w-full transition-opacity duration-200 select-none",
                      !isUrlLoaded ? "opacity-0" : "opacity-100",
                    )}
                    loading={pageNumber === 1 ? "eager" : "lazy"}
                    unoptimized
                    onLoad={() => {
                      setLoadedPageNumbers((prev) => {
                        const next = new Set(prev);
                        next.add(pageNumber);
                        return next;
                      });
                    }}
                    onError={() => {
                      setFailedPages((prev) => new Set(prev).add(pageNumber));
                    }}
                  />
                </>
              ) : (
                <div className="bg-muted flex aspect-3/4 w-full items-center justify-center">
                  <div className="text-muted-foreground text-sm">
                    {t`Page ${pageNumber} image not available`}
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {hasMoreToRender && (
          <div ref={sentinelRef} aria-hidden className="h-1" />
        )}
      </div>
    </div>
  );
}
