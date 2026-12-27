"use client";

import { memo } from "react";
import { useLingui } from "@lingui/react/macro";

import { CircularProgressCombined } from "@hvelv/ui/components/circularLoading";
import {
  CheckCircle2,
  Play,
  RefreshCw,
  X,
  XCircle,
} from "@hvelv/ui/components/icons";

import { DocumentTypeIcon } from "@/features/documents";
import { formatFileSize } from "@/lib/utils/text/format";

import type { FileProgress } from "./fileProgress";

interface UploadProgressFileRowProps {
  file: FileProgress;
  onRetry: (fileId: string) => void;
  onResume: (fileId?: string) => void;
  onCancel: (fileId: string) => void;
}

export const UploadProgressFileRow = memo(function UploadProgressFileRow({
  file,
  onRetry,
  onResume,
  onCancel,
}: UploadProgressFileRowProps) {
  const { t } = useLingui();

  return (
    <div className="group/file bg-muted/30 hover:bg-muted/50 flex items-center gap-2 rounded-md border p-1.5 transition-colors">
      <div className="bg-muted flex size-6 shrink-0 items-center justify-center rounded">
        <DocumentTypeIcon
          value={file.contentType}
          size={16}
          className="text-muted-foreground"
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-center gap-1.5">
          <span className="text-foreground truncate text-xs font-medium">
            {file.name}
          </span>
          {file.status === "uploading" && (
            <span className="text-muted-foreground shrink-0 text-xs">
              {formatFileSize((file.size * file.progress) / 100)} /{" "}
              {formatFileSize(file.size)}
            </span>
          )}
          {file.status === "processing" && (
            <span className="text-muted-foreground shrink-0 text-xs">{t`Processing…`}</span>
          )}
        </div>
        {file.status === "uploading" && (
          <div className="bg-muted h-0.5 w-full overflow-hidden rounded-full">
            <div
              className="bg-primary h-full transition-all duration-300"
              style={{ width: `${file.progress}%` }}
            />
          </div>
        )}
        {file.status === "error" && (
          <p className="text-destructive text-xs">{file.error}</p>
        )}
        {file.status === "cancelled" && (
          <p className="text-muted-foreground text-xs">{t`Upload cancelled`}</p>
        )}
      </div>

      <div className="relative flex shrink-0 items-center">
        {file.status === "processing" && (
          <div className="relative size-4">
            <CircularProgressCombined value={null} size={16} thickness={2} />
          </div>
        )}
        {file.status === "complete" && (
          <CheckCircle2 className="text-primary size-4" />
        )}
        {file.status === "error" && (
          <button
            type="button"
            onClick={() => onRetry(file.id)}
            className="text-destructive hover:text-destructive/80 flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-xs transition-colors"
            title={t`Retry upload`}
          >
            <RefreshCw className="size-3" />
            <span>{t`Retry`}</span>
          </button>
        )}
        {file.status === "uploading" && (
          <div className="relative size-8">
            <CircularProgressCombined
              value={file.progress}
              size={32}
              thickness={2}
            />
            {file.progress < 90 && (
              <button
                type="button"
                onClick={() => onCancel(file.id)}
                className="bg-background/95 hover:bg-background absolute inset-0 flex cursor-pointer items-center justify-center rounded-full opacity-0 backdrop-blur-sm transition-all group-focus-within/file:opacity-100 group-hover/file:opacity-100"
                aria-label={t`Cancel upload`}
                title={t`Cancel upload`}
              >
                <X className="text-foreground size-3" />
              </button>
            )}
          </div>
        )}
        {file.status === "paused" && (
          <div className="relative size-8">
            <CircularProgressCombined
              value={file.progress}
              size={32}
              thickness={3}
            />
            <button
              type="button"
              onClick={() => onResume(file.id)}
              className="bg-background/95 hover:bg-background absolute inset-0 flex cursor-pointer items-center justify-center rounded-full opacity-0 backdrop-blur-sm transition-all group-focus-within/file:opacity-100 group-hover/file:opacity-100"
              aria-label={t`Resume upload`}
              title={t`Resume upload`}
            >
              <Play className="text-foreground size-3" />
            </button>
            {file.progress < 90 && (
              <button
                type="button"
                onClick={() => onCancel(file.id)}
                className="bg-destructive/90 hover:bg-destructive absolute -top-1 -right-1 flex size-4 cursor-pointer items-center justify-center rounded-full opacity-0 transition-all group-focus-within/file:opacity-100 group-hover/file:opacity-100"
                aria-label={t`Cancel upload`}
                title={t`Cancel upload`}
              >
                <X className="text-destructive-foreground size-2.5" />
              </button>
            )}
          </div>
        )}
        {file.status === "pending" && (
          <div className="relative">
            <button
              type="button"
              onClick={() => onResume(file.id)}
              className="text-muted-foreground hover:text-foreground flex size-6 cursor-pointer items-center justify-center transition-colors"
              aria-label={t`Start upload`}
              title={t`Start upload`}
            >
              <Play className="size-3" />
            </button>
            <button
              type="button"
              onClick={() => onCancel(file.id)}
              className="text-muted-foreground hover:text-foreground absolute top-0 -right-1 flex size-6 cursor-pointer items-center justify-center opacity-0 transition-opacity group-focus-within/file:opacity-100 group-hover/file:opacity-100"
              aria-label={t`Cancel upload`}
              title={t`Cancel upload`}
            >
              <X className="size-3" />
            </button>
          </div>
        )}
        {file.status === "cancelled" && (
          <XCircle className="text-muted-foreground size-4" />
        )}
      </div>
    </div>
  );
});
