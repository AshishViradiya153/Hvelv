"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";

import "react-pdf/dist/Page/TextLayer.css";

import { Button } from "./button";
import { DocViewerSidebarSkeleton } from "./documentViewerSidebar";
import { Input } from "./input";
import { Skeleton } from "./skeleton";

export function PDFViewerLoadingSkeleton({
  sidebarOpen,
  sidebarInline,
}: {
  sidebarOpen: boolean;
  sidebarInline: boolean;
}) {
  return (
    <div
      className="bg-muted/30 absolute inset-0 z-20 flex"
      aria-busy
      aria-label="Loading PDF"
    >
      {sidebarOpen ? <DocViewerSidebarSkeleton inline={sidebarInline} /> : null}
      <div className="flex min-w-0 flex-1 items-start justify-center overflow-auto p-6 pt-8">
        <Skeleton className="aspect-8.5/11 w-full max-w-2xl shrink-0" />
      </div>
    </div>
  );
}

export function SearchInput({
  value,
  onValueChange,
  onApply,
  onClear,
}: {
  value: string;
  onValueChange: (value: string) => void;
  onApply: () => void;
  onClear: () => void;
}) {
  return (
    <div className="space-y-3">
      <Input
        placeholder="Search text"
        value={value}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
          onValueChange(event.target.value)
        }
        onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>) => {
          if (event.key === "Enter") {
            onApply();
          }
        }}
      />
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClear}
          text="Clear"
        />
        <Button type="button" size="sm" onClick={onApply} text="Search" />
      </div>
    </div>
  );
}

export type {
  PDFViewerPageOverlayProps,
  PDFViewerHandle,
  PDFViewerScrollDirection,
  PDFViewerVisiblePagesRange,
  PDFViewerRenderRange,
  PDFViewerProps,
} from "./pdfViewerModel";

export function destroyPdf(pdf: PDFDocumentProxy): void {
  void pdf.cleanup();
}
