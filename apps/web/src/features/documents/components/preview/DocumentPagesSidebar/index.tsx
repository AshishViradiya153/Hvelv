"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  ResizableSheetContent,
  Sheet,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";

import { useAgreementPages } from "@/features/agreements";

import { PagesContent } from "./PagesContent";

interface DocumentPagesSidebarProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  linkId: string;
  documentName: string;
  assetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
  accessReady?: boolean | undefined;
  accessError?: Error | null | undefined;
  isAccessLoading?: boolean | undefined;
  isWaitingForAccess?: boolean | undefined;
  onRetryAccess?: (() => void) | undefined;
}

export function DocumentPagesSidebar({
  isOpen,
  onOpenChange,
  linkId,
  documentName,
  assetToken,
  previewToken,
  accessReady = true,
  accessError = null,
  isAccessLoading = false,
  isWaitingForAccess = false,
  onRetryAccess,
}: DocumentPagesSidebarProps) {
  const { t } = useLingui();
  const [loadedPageNumbers, setLoadedPageNumbers] = useState<Set<number>>(
    new Set(),
  );
  const { pages, pageCount, hasPages, isPending, error, refetch } =
    useAgreementPages({
      linkId: isOpen ? linkId : null,
      enabled: isOpen && accessReady && Boolean(assetToken || previewToken),
      assetToken,
      previewToken,
    });

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <ResizableSheetContent
        storageKey="document-pages-sheet-width"
        defaultWidth={896}
        minWidth={480}
        className="w-full gap-0!"
      >
        <SheetHeader>
          <SheetTitle>{documentName}</SheetTitle>
        </SheetHeader>
        <div
          className="relative min-h-0 flex-1 overflow-auto px-2 py-2"
          style={{ height: "calc(100vh - 6rem)" }}
        >
          {error ? (
            <div className="flex h-full items-center justify-center">
              <div className="text-center">
                <p className="text-muted-foreground text-sm font-medium">
                  {t`Couldn't load the agreement pages`}
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {t`Check your connection and try again.`}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  text={t`Retry`}
                  onClick={() => void refetch()}
                />
              </div>
            </div>
          ) : (
            <PagesContent
              documentHasPages={Boolean(hasPages)}
              pageCount={pageCount}
              pages={pages}
              loadedPageNumbers={loadedPageNumbers}
              setLoadedPageNumbers={setLoadedPageNumbers}
              documentName={documentName}
              isLoading={Boolean(isPending)}
              accessReady={accessReady}
              accessError={accessError}
              isAccessLoading={isAccessLoading}
              isWaitingForAccess={isWaitingForAccess}
              onRetryAccess={onRetryAccess}
            />
          )}
        </div>
      </ResizableSheetContent>
    </Sheet>
  );
}
