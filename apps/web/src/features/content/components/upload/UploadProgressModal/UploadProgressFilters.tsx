"use client";

import { useLingui } from "@lingui/react/macro";

import { CheckCircle2, Download, XCircle } from "@hvelv/ui/components/icons";

import type { FilterType } from "./fileProgress";

type FileStats = {
  totalFiles: number;
  uploadingFiles: number;
  pausedFiles: number;
  processingFiles?: number | undefined;
  errorFiles: number;
  cancelledFilesCount: number;
};

interface UploadProgressFiltersProps {
  filter: FilterType;
  setFilter: (filter: FilterType) => void;
  fileStats: FileStats;
  uploadedCountLabel: string;
  uploadingCountLabel: string;
  failedCountLabel: string;
  cancelledCountLabel: string;
}

export function UploadProgressFilters({
  filter,
  setFilter,
  fileStats,
  uploadedCountLabel,
  uploadingCountLabel,
  failedCountLabel,
  cancelledCountLabel,
}: UploadProgressFiltersProps) {
  const { t } = useLingui();

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => setFilter("all")}
        className={`border-primary/20 bg-primary/5 hover:bg-primary/10 flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs transition-colors ${
          filter === "all" ? "bg-primary/15 border-primary/30" : "bg-primary/5"
        }`}
      >
        <span className="text-foreground font-medium">{t`All`}</span>
        <span className="text-muted-foreground">({fileStats.totalFiles})</span>
      </button>
      <button
        type="button"
        onClick={() => setFilter("uploaded")}
        className={`border-primary/20 bg-primary/5 hover:bg-primary/10 flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs transition-colors ${
          filter === "uploaded"
            ? "bg-primary/15 border-primary/30"
            : "bg-primary/5"
        }`}
      >
        <CheckCircle2 className="text-primary size-2.5" />
        <span className="text-foreground font-medium">
          {uploadedCountLabel}
        </span>
      </button>
      {(fileStats.uploadingFiles > 0 ||
        fileStats.pausedFiles > 0 ||
        (fileStats.processingFiles ?? 0) > 0) && (
        <button
          type="button"
          onClick={() => setFilter("uploading")}
          className={`border-primary/20 bg-primary/5 hover:bg-primary/10 flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs transition-colors ${
            filter === "uploading"
              ? "bg-primary/15 border-primary/30"
              : "bg-primary/5"
          }`}
        >
          <Download className="text-primary size-2.5 animate-pulse" />
          <span className="text-foreground font-medium">
            {uploadingCountLabel}
          </span>
        </button>
      )}
      {fileStats.errorFiles > 0 && (
        <button
          type="button"
          onClick={() => setFilter("failed")}
          className={`hover:bg-destructive/20 flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs transition-colors ${
            filter === "failed"
              ? "bg-destructive/20 border-destructive"
              : "border-destructive/50 bg-destructive/10"
          }`}
        >
          <span className="text-destructive font-medium">
            {failedCountLabel}
          </span>
        </button>
      )}
      {fileStats.cancelledFilesCount > 0 && (
        <button
          type="button"
          onClick={() => setFilter("cancelled")}
          className={`hover:bg-muted flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs transition-colors ${
            filter === "cancelled"
              ? "bg-muted border-foreground-lighter"
              : "border-foreground-lighter/50 bg-muted/50"
          }`}
        >
          <XCircle className="text-muted-foreground size-2.5" />
          <span className="text-muted-foreground font-medium">
            {cancelledCountLabel}
          </span>
        </button>
      )}
    </div>
  );
}
