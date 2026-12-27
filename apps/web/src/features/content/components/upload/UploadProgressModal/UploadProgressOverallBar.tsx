"use client";

import { useLingui } from "@lingui/react/macro";

import { formatFileSize } from "@/lib/utils/text/format";

interface UploadProgressBarProps {
  overallProgress: number;
  uploadedSize: number;
  totalSize: number;
  isProcessing?: boolean | undefined;
}

export function UploadProgressOverallBar({
  overallProgress,
  uploadedSize,
  totalSize,
  isProcessing = false,
}: UploadProgressBarProps) {
  const { t } = useLingui();

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground font-medium">
          {isProcessing ? t`Processing…` : t`Overall Progress`}
        </span>
        <span className="text-muted-foreground">
          {formatFileSize(uploadedSize)} / {formatFileSize(totalSize)} •{" "}
          {overallProgress}%
        </span>
      </div>
      <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
        <div
          className="bg-primary h-full transition-all duration-300"
          style={{ width: `${overallProgress}%` }}
        />
      </div>
    </div>
  );
}
