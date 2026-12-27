"use client";

import { CircularProgressCombined } from "@hvelv/ui/components/circularLoading";

import { formatFileSize } from "@/lib/utils/text/format";

interface MinimizedUploadProps {
  overallProgress: number;
  uploadedSize: number;
  totalSize: number;
  minimizedFilesLabel: string;
  minimizedProgressLabel: string;
}

export function UploadProgressMinimized({
  overallProgress,
  uploadedSize,
  totalSize,
  minimizedFilesLabel,
  minimizedProgressLabel,
}: MinimizedUploadProps) {
  return (
    <div className="bg-muted/20 flex items-center gap-2.5 px-3 py-2.5">
      <CircularProgressCombined
        value={overallProgress}
        size={32}
        thickness={3}
      />
      <div className="flex flex-1 flex-col gap-0.5">
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-foreground font-semibold">
            {minimizedFilesLabel}
          </span>
          <span className="text-muted-foreground">•</span>
          <span className="text-muted-foreground text-xs">
            {minimizedProgressLabel}
          </span>
        </div>
        <div className="text-muted-foreground text-xs">
          {formatFileSize(uploadedSize)} / {formatFileSize(totalSize)}
        </div>
      </div>
    </div>
  );
}
