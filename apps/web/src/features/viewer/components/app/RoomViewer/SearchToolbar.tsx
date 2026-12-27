"use client";

import { useLingui } from "@lingui/react/macro";

import type { ExportFormat } from "@hvelv/shared/lib/exportFormat";
import { Button } from "@hvelv/ui/components/button";
import { Download, Search, X } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import { cn } from "@hvelv/ui/lib/utils";

import { IndexExportFormatSelect } from "@/components/common/forms/ExportFormatSelect";
import { VIEWER_TOOLBAR_ROW } from "@/features/viewer/components/app/chrome/nav/viewerLayout";

interface ViewerSearchProps {
  query: string;
  onQueryChange: (query: string) => void;
  onClear: () => void;
  hasDownloadableItems: boolean;
  onBulkDownload: () => void;
  enableIndexFile: boolean;
  /** A preview cannot export; the server refuses it. */
  isPreview?: boolean | undefined;
  onIndexDownload: (format: ExportFormat) => void;
  className?: string | undefined;
}

export function SearchToolbar({
  query,
  onQueryChange,
  onClear,
  hasDownloadableItems,
  onBulkDownload,
  enableIndexFile,
  isPreview = false,
  onIndexDownload,
  className,
}: ViewerSearchProps) {
  const { t } = useLingui();
  const showActions = hasDownloadableItems || (enableIndexFile && !isPreview);

  return (
    <div className={cn(VIEWER_TOOLBAR_ROW, className)}>
      <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
        <Search
          aria-hidden
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
        />
        <Input
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={t`Search folders and documents…`}
          aria-label={t`Search folders and documents`}
          className="h-7 w-full pr-8 pl-8 text-xs"
        />
        {query ? (
          <button
            type="button"
            onClick={onClear}
            className="text-muted-foreground hover:text-foreground absolute top-1/2 right-1.5 flex size-5 -translate-y-1/2 items-center justify-center rounded-sm"
            aria-label={t`Clear search`}
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>

      {showActions ? (
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {enableIndexFile && !isPreview ? (
            <IndexExportFormatSelect
              onExport={onIndexDownload}
              tooltip={t`Download index`}
            />
          ) : null}
          {hasDownloadableItems ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={<Download />}
              text={t`Download`}
              onClick={onBulkDownload}
              tooltip={t`Download zip`}
              className={"h-7"}
              innerClassName={"gap-1 text-xs font-medium [&_svg]:size-3.5"}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
