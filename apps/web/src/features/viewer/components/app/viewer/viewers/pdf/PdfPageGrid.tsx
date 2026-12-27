"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { LayoutGrid } from "@hvelv/ui/components/icons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@hvelv/ui/components/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import type { ViewerNavbarAction } from "@/features/viewer/components/app/chrome/nav/ViewNavbar";
import { useOptionalViewerSession } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";
import { shouldShowPageGridControl } from "@/features/viewer/components/app/ScreenFencing";
import { sharedRemintAssetToken } from "@/features/viewer/hooks/load/preloadImageWithRemint";
import { pageAssetUrl } from "@/features/viewer/shared/view/analytics/pageOneUrl.ts";
import { documentIdFromUrl } from "@/features/viewer/shared/view/links/loads/documentIdFromUrl.ts";
import { refreshAssetUrl } from "@/features/viewer/shared/view/links/loads/refreshAssetUrl.ts";

export type PdfPageGridPage = {
  pageNumber: number;
  url?: string | undefined;
  file?: string | undefined;
};

type PdfPageGridProps = {
  pages: PdfPageGridPage[];
  currentPage: number;
  onSelectPage: (pageNumber: number) => void;
  linkId?: string | null | undefined;
};

function shouldShowPdfPageGrid(pages: PdfPageGridPage[]): boolean {
  let n = 0;
  for (const page of pages) {
    if (!pageAssetUrl(page)) continue;
    n += 1;
    if (n > 1) return true;
  }
  return false;
}

export function withPdfPageGridAction(
  actions: ViewerNavbarAction[],
  opts: {
    pages: PdfPageGridPage[];
    currentPage: number;
    onSelectPage: (pageNumber: number) => void;
    linkId?: string | null | undefined;
    label: string;
  },
): ViewerNavbarAction[] {
  if (!shouldShowPdfPageGrid(opts.pages)) return actions;
  return [
    {
      id: "page-grid",
      label: opts.label,
      node: (
        <PdfPageGrid
          pages={opts.pages}
          currentPage={opts.currentPage}
          onSelectPage={opts.onSelectPage}
          linkId={opts.linkId}
        />
      ),
    },
    ...actions,
  ];
}

const PdfPageThumb = memo(function PdfPageThumb({
  pageNumber,
  src,
  label,
  selected,
  onSelect,
  onSrcError,
  setCurrentEl,
}: {
  pageNumber: number;
  src: string;
  label: string;
  selected: boolean;
  onSelect: (pageNumber: number) => void;
  onSrcError: () => void;
  setCurrentEl: (pageNumber: number, node: HTMLButtonElement | null) => void;
}) {
  const [loaded, setLoaded] = useState(false);

  const [prevSrc, setPrevSrc] = useState(src);
  if (src !== prevSrc) {
    setPrevSrc(src);
    setLoaded(false);
  }

  return (
    <button
      ref={(node) => setCurrentEl(pageNumber, node)}
      type="button"
      onClick={() => onSelect(pageNumber)}
      aria-current={selected ? "page" : undefined}
      aria-label={label}
      className={cn(
        "bg-muted focus-visible:ring-ring relative overflow-hidden rounded-md border outline-none focus-visible:ring-2",
        selected
          ? "border-primary ring-primary ring-2"
          : "border-border hover:border-foreground/30",
      )}
    >
      <div className="aspect-3/4 w-full">
        {/* eslint-disable @next/next/no-img-element -- signed thumbnail URLs, not static assets */}
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className={cn(
            "size-full object-contain transition-opacity duration-150",
            loaded ? "opacity-100" : "opacity-0",
          )}
          onLoad={() => setLoaded(true)}
          onError={onSrcError}
        />
        {/* eslint-enable @next/next/no-img-element */}
      </div>
      <span
        aria-hidden
        className={cn(
          "absolute right-1 bottom-1 rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums",
          selected
            ? "bg-primary text-primary-foreground"
            : "bg-background/90 text-foreground",
        )}
      >
        {pageNumber}
      </span>
    </button>
  );
});

function PdfPageGrid({
  pages,
  currentPage,
  onSelectPage,
  linkId,
}: PdfPageGridProps) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  const [mintToken, setMintToken] = useState<string | null>(null);
  const fenceActive = useOptionalViewerSession()?.enableScreenFencing === true;
  const currentThumbRef = useRef<HTMLButtonElement | null>(null);
  const remintInflightRef = useRef<Promise<string | null> | null>(null);
  const remintAttemptedRef = useRef(false);
  const pagesLabel = t`Pages`;

  const sorted = useMemo(
    () =>
      pages
        .filter((p) => pageAssetUrl(p))
        .slice()
        .sort((a, b) => a.pageNumber - b.pageNumber),
    [pages],
  );

  const resolveSrc = useCallback(
    (page: PdfPageGridPage) => {
      const base = pageAssetUrl(page);
      return mintToken ? refreshAssetUrl(base, mintToken) : base;
    },
    [mintToken],
  );

  const remintOnce = useCallback(() => {
    if (remintAttemptedRef.current) return;
    const id = linkId?.trim();
    if (!id) {
      remintAttemptedRef.current = true;
      return;
    }
    remintAttemptedRef.current = true;
    if (!remintInflightRef.current) {
      const base = sorted[0] ? pageAssetUrl(sorted[0]) : "";
      let assetToken: string | null = null;
      try {
        assetToken = new URL(
          base,
          typeof window === "undefined"
            ? "http://local.invalid"
            : window.location.origin,
        ).searchParams.get("assetToken");
      } catch {
        // Keep the body token absent; the server falls back to the cookie.
      }
      remintInflightRef.current = sharedRemintAssetToken(id, {
        assetToken,
        documentId: documentIdFromUrl(base),
      }).finally(() => {
        remintInflightRef.current = null;
      });
    }
    void remintInflightRef.current.then((token) => {
      if (token) setMintToken(token);
    });
  }, [linkId, sorted]);

  const currentPageRef = useRef(currentPage);
  useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);

  const setCurrentEl = useCallback(
    (pageNumber: number, node: HTMLButtonElement | null) => {
      if (pageNumber === currentPageRef.current) {
        currentThumbRef.current = node;
      }
    },
    [],
  );

  const handleSelect = useCallback(
    (pageNumber: number) => {
      onSelectPage(pageNumber);
      setOpen(false);
    },
    [onSelectPage],
  );

  const handleOpenAutoFocus = useCallback((event: Event) => {
    event.preventDefault();
    currentThumbRef.current?.focus();
  }, []);

  useEffect(() => {
    if (open) remintAttemptedRef.current = false;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => {
      const el = currentThumbRef.current;
      el?.scrollIntoView({ block: "nearest", inline: "nearest" });
      el?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, currentPage]);

  // Unmounting also drops the portal, so a fence turned on mid-session cannot
  // leave an open grid behind.
  if (
    !shouldShowPageGridControl({
      fenceActive,
      hasMultiplePages: sorted.length > 1,
    })
  ) {
    return null;
  }

  let grid: ReactNode = null;
  if (open) {
    grid = (
      <div
        role="list"
        aria-label={pagesLabel}
        className="grid grid-cols-3 gap-3 @min-[34rem]:grid-cols-4 @min-[42rem]:grid-cols-5 @min-[50rem]:grid-cols-6"
      >
        {sorted.map((page) => {
          const pageNumber = page.pageNumber;
          const selected = pageNumber === currentPage;
          return (
            <div key={pageNumber} role="listitem">
              <PdfPageThumb
                pageNumber={pageNumber}
                src={resolveSrc(page)}
                label={t`Page ${pageNumber}`}
                selected={selected}
                onSelect={handleSelect}
                onSrcError={remintOnce}
                setCurrentEl={setCurrentEl}
              />
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip {...(open ? { open: false } : {})}>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="secondary"
              size="icon"
              icon={<LayoutGrid className="size-4" />}
              aria-label={pagesLabel}
              aria-expanded={open}
              aria-haspopup="dialog"
            />
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>
          <p>{pagesLabel}</p>
        </TooltipContent>
      </Tooltip>
      <PopoverContent
        align="end"
        side="bottom"
        sideOffset={8}
        collisionPadding={12}
        onOpenAutoFocus={handleOpenAutoFocus}
        className="relative w-[min(60rem,calc(100vw-2rem))] overflow-visible border-0 bg-transparent p-0 shadow-none"
      >
        {/* Caret - panel reads as attached to the trigger */}
        <div
          aria-hidden
          className="bg-popover/80 border-border absolute -top-1.5 right-3 size-3 rotate-45 border-t border-l"
        />
        <div className="border-border bg-popover/80 @container max-h-[min(70vh,42rem)] overflow-y-auto rounded-md border p-3 shadow-md supports-backdrop-filter:backdrop-blur-md">
          {grid}
        </div>
      </PopoverContent>
    </Popover>
  );
}
