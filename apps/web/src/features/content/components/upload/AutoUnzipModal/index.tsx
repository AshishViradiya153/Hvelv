"use client";

import {
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import {
  Archive,
  CheckCircle2,
  AlertCircle as CircleAlert,
  FileArchive,
  Pause,
  Play,
  RotateCcw,
  UploadCloud,
  XCircle,
} from "@hvelv/ui/components/icons";
import { Spinner } from "@hvelv/ui/components/spinner";
import { cn } from "@hvelv/ui/lib/utils";

import type { UnzipUploadStatus } from "@/lib/actions/unzip";
import {
  ARCHIVE_EXTENSIONS,
  isSupportedArchiveName,
  SUPPORTED_ARCHIVE_ACCEPT,
} from "@/lib/unzip/archiveTypes";
import { extractionPercent, type AutoUnzipStage } from "@/lib/unzip/stages";
import { UNZIP_MAX_UPLOAD_BYTES } from "@/lib/unzip/uploadLimit";
import { formatFileSize } from "@/lib/utils/text/format";

import type { AutoUnzip } from "./useAutoUnzip";

function ProgressBar({ percent }: { percent: number }) {
  return (
    <div
      className="bg-foreground/10 h-2 w-full overflow-hidden rounded-full"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
    >
      <div
        className="bg-primary h-full rounded-full transition-all duration-300"
        style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
      />
    </div>
  );
}

function StatusChip({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <Spinner className="size-3" />
      <p className="text-muted-foreground text-sm">{children}</p>
    </div>
  );
}

function FileDropzone({
  stage,
  openFilePicker,
  handleFileSelected,
  fileInputRef,
}: {
  stage: AutoUnzipStage;
  openFilePicker: () => void;
  handleFileSelected: (file: File | null) => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
}) {
  const { t } = useLingui();
  const dragDepth = useRef(0);
  const [isDragOver, setIsDragOver] = useState(false);
  const maxUploadLabel = formatFileSize(UNZIP_MAX_UPLOAD_BYTES);

  return (
    <div
      className={cn(
        "border-muted-foreground/25 hover:border-muted-foreground/50 flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors",
        isDragOver && "border-primary bg-primary/5 hover:border-primary",
      )}
      role="button"
      tabIndex={0}
      aria-label={t`Upload an archive`}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        if (stage === "validating") return;
        openFilePicker();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
          e.preventDefault();
          openFilePicker();
        }
      }}
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.stopPropagation();
        dragDepth.current += 1;
        setIsDragOver(true);
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.stopPropagation();
      }}
      onDragLeave={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.stopPropagation();
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setIsDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        dragDepth.current = 0;
        setIsDragOver(false);
        const file = Array.from(e.dataTransfer.files).find((f) =>
          isSupportedArchiveName(f.name),
        );
        void handleFileSelected(file ?? null);
      }}
    >
      {stage === "validating" ? (
        <div className="flex items-center gap-2">
          <Spinner className="size-4" />
          <p className="text-sm">{t`Validating archive…`}</p>
        </div>
      ) : (
        <>
          <UploadCloud className="text-muted-foreground size-8" />
          <p className="text-sm font-medium">
            {isDragOver
              ? t`Drop the archive to extract`
              : t`Drop archive here or click to upload`}
          </p>
          <p className="text-muted-foreground text-xs">
            {t`${ARCHIVE_EXTENSIONS} archives up to ${maxUploadLabel}. Extracted files are added to the current folder.`}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={openFilePicker}
            icon={<FileArchive className="size-4" />}
            text={t`Browse ZIP file`}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept={SUPPORTED_ARCHIVE_ACCEPT}
            className="hidden"
            aria-hidden="true"
            tabIndex={-1}
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              e.target.value = "";
              void handleFileSelected(file);
            }}
          />
        </>
      )}
    </div>
  );
}

function SummaryList({
  title,
  items,
  tone,
}: {
  title: string;
  items: Array<{ path: string; reason: string }>;
  tone: "skip" | "fail";
}) {
  if (items.length === 0) return null;
  const Icon = tone === "skip" ? CircleAlert : XCircle;
  return (
    <div className="space-y-1.5">
      <p className="text-muted-foreground text-xs font-medium uppercase">
        {title} ({items.length})
      </p>
      <ul className="max-h-36 space-y-1 overflow-y-auto">
        {items.map((item) => (
          <li
            key={`${item.path}::${item.reason}`}
            className="flex items-start gap-2 text-sm"
          >
            <Icon className="text-warning mt-0.5 size-3.5 shrink-0" />
            <span className="min-w-0 flex-1 truncate">{item.path}</span>
            <span className="text-muted-foreground shrink-0 text-xs">
              {item.reason}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

type UnzipJobState = UnzipUploadStatus["state"];

function UploadingStage({
  fileName,
  fileSize,
  uploadPercent,
  uploadPaused,
  resumeUpload,
  pauseUpload,
  cancelUpload,
}: {
  fileName: string | null;
  fileSize: number | null;
  uploadPercent: number | null;
  uploadPaused: boolean;
  resumeUpload: () => void;
  pauseUpload: () => void;
  cancelUpload: () => void;
}) {
  const { t } = useLingui();
  return (
    <>
      <div className="flex items-center gap-3">
        <Archive className="text-muted-foreground size-5" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{fileName}</p>
          <p className="text-muted-foreground text-xs">
            {formatFileSize(fileSize ?? 0)} ·{" "}
            {uploadPaused ? t`Paused` : t`Uploading…`}
          </p>
        </div>
        <Badge variant="secondary">{uploadPercent ?? 0}%</Badge>
      </div>
      <ProgressBar percent={uploadPercent ?? 0} />
      <p className="text-muted-foreground text-xs">
        {t`Uploads pause and resume automatically if your connection drops.`}
      </p>
      <div className="flex items-center justify-end gap-2">
        {uploadPaused ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void resumeUpload()}
            icon={<Play className="size-4" />}
            text={t`Resume`}
          />
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void pauseUpload()}
            icon={<Pause className="size-4" />}
            text={t`Pause`}
          />
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void cancelUpload()}
          text={t`Cancel upload`}
        />
      </div>
    </>
  );
}

function ExtractingStage({
  fileName,
  stage,
  job,
  progressPercent,
  extractedCount,
  totalCount,
  cancelJob,
}: {
  fileName: string | null;
  stage: AutoUnzipStage;
  job: UnzipJobState;
  progressPercent: number;
  extractedCount: number;
  totalCount: number;
  cancelJob: () => void;
}) {
  const { t } = useLingui();
  return (
    <>
      <div className="flex items-center gap-3">
        <Archive className="text-muted-foreground size-5" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{fileName}</p>
          {stage === "uploaded" ? (
            <StatusChip>{t`Uploaded - preparing extraction…`}</StatusChip>
          ) : job && job.totalEntries > 0 ? (
            <p className="text-muted-foreground text-xs">
              {t`${extractedCount} of ${totalCount} files extracted`}
            </p>
          ) : (
            <StatusChip>{t`Reading archive…`}</StatusChip>
          )}
        </div>
        <Badge variant="secondary">{progressPercent}%</Badge>
      </div>
      <ProgressBar percent={progressPercent} />
      <div className="flex items-center justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void cancelJob()}
          text={t`Cancel extraction`}
        />
      </div>
      <p className="text-muted-foreground text-xs">
        {t`You can close this window - extraction continues in the background and you'll see the result here next time.`}
      </p>
    </>
  );
}

function CompletedStage({
  extractedCount,
  reset,
  closeModal,
}: {
  extractedCount: number;
  reset: () => void;
  closeModal: () => void;
}) {
  const { t } = useLingui();
  return (
    <>
      <div className="flex flex-col items-center gap-2 py-4 text-center">
        <CheckCircle2 className="text-success size-10" />
        <p className="text-sm font-medium">
          {t`${extractedCount} files extracted`}
        </p>
        <p className="text-muted-foreground text-xs">
          {t`Files were added to the current folder. The archive stays in your library as a download-only document.`}
        </p>
      </div>
      <div className="flex justify-end gap-2">
        <Button
          variant="default"
          size="sm"
          onClick={() => {
            reset();
            closeModal();
          }}
          text={t`Done`}
        />
      </div>
    </>
  );
}

function PartialStage({
  job,
  extractedCount,
  reset,
  closeModal,
}: {
  job: NonNullable<UnzipJobState>;
  extractedCount: number;
  reset: () => void;
  closeModal: () => void;
}) {
  const { t } = useLingui();
  return (
    <>
      <div className="flex flex-col items-center gap-2 py-3 text-center">
        <CircleAlert className="text-warning size-10" />
        <p className="text-sm font-medium">
          {t`${extractedCount} files extracted`}
        </p>
        <p className="text-muted-foreground text-xs">
          {t`Some files were skipped or failed. You can review them below.`}
        </p>
      </div>
      <div className="space-y-3">
        <SummaryList title={t`Failed files`} items={job.failed} tone="fail" />
        <SummaryList title={t`Skipped files`} items={job.skipped} tone="skip" />
      </div>
      <div className="flex justify-end">
        <Button
          variant="default"
          size="sm"
          onClick={() => {
            reset();
            closeModal();
          }}
          text={t`Done`}
        />
      </div>
    </>
  );
}

function FailedStage({
  error,
  job,
  retryUpload,
  retryJob,
  discardUpload,
  reset,
  closeModal,
}: {
  error: string | null;
  job: UnzipJobState;
  retryUpload: () => void;
  retryJob: () => void;
  discardUpload: () => void;
  reset: () => void;
  closeModal: () => void;
}) {
  const { t } = useLingui();
  return (
    <>
      <div className="flex flex-col items-center gap-2 py-4 text-center">
        <XCircle className="text-destructive size-10" />
        <p className="text-sm font-medium">{t`The archive could not be processed`}</p>
        <p className="text-muted-foreground max-w-sm text-xs">
          {error ?? job?.error ?? t`Something went wrong. Please try again.`}
        </p>
      </div>
      <div className="flex justify-end gap-2">
        {job != null ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void retryJob()}
            icon={<RotateCcw className="size-4" />}
            text={t`Retry extraction`}
          />
        ) : (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void discardUpload()}
              text={t`Discard upload`}
            />
            <Button
              variant="default"
              size="sm"
              onClick={() => void retryUpload()}
              icon={<RotateCcw className="size-4" />}
              text={t`Try again`}
            />
          </>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            reset();
            closeModal();
          }}
          text={t`Done`}
        />
      </div>
    </>
  );
}

function CancelledStage({
  reset,
  closeModal,
}: {
  reset: () => void;
  closeModal: () => void;
}) {
  const { t } = useLingui();
  return (
    <>
      <div className="flex flex-col items-center gap-2 py-4 text-center">
        <XCircle className="text-muted-foreground size-10" />
        <p className="text-sm font-medium">{t`Extraction cancelled`}</p>
        <p className="text-muted-foreground max-w-sm text-xs">
          {t`Uploaded files created so far were cleaned up. Nothing was left behind.`}
        </p>
      </div>
      <div className="flex justify-end">
        <Button
          variant="default"
          size="sm"
          onClick={() => {
            reset();
            closeModal();
          }}
          text={t`Done`}
        />
      </div>
    </>
  );
}

export function AutoUnzipModal({ unzip }: { unzip: AutoUnzip }) {
  const { t } = useLingui();
  const {
    isOpen,
    closeModal,
    reset,
    stage,
    fileName,
    fileSize,
    uploadPercent,
    uploadPaused,
    error,
    job,
    openFilePicker,
    handleFileSelected,
    fileInputRef,
    pauseUpload,
    resumeUpload,
    cancelUpload,
    cancelJob,
    retryUpload,
    retryJob,
    discardUpload,
  } = unzip;

  const canClose = stage !== "uploading";
  const title = useMemo(() => {
    switch (stage) {
      case "uploading":
        return t`Uploading archive…`;
      case "uploaded":
        return t`Preparing extraction…`;
      case "extracting":
        return t`Extracting archive…`;
      case "completed":
        return t`Extraction complete`;
      case "partial":
        return t`Extraction finished with issues`;
      case "failed":
        return t`Extraction failed`;
      case "cancelled":
        return t`Extraction cancelled`;
      case "idle":
      case "selecting":
      case "validating":
      default:
        return t`Upload auto-unzip`;
    }
  }, [stage, t]);

  const extractedCount = job?.extractedFiles ?? 0;
  const totalCount = job?.totalEntries ?? 0;

  const progressPercent =
    stage === "uploading" ? (uploadPercent ?? 0) : extractionPercent(job);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && canClose && closeModal()}
    >
      <DialogContent
        data-prevent-global-drop="true"
        size="medium"
        className="max-h-[85vh] overflow-y-auto"
        hideClose={!canClose}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">{title}</DialogDescription>
        </DialogHeader>
        <DialogSection
          className="space-y-4"
          aria-live={
            stage === "extracting" || stage === "uploading"
              ? "polite"
              : undefined
          }
        >
          {(stage === "idle" ||
            stage === "selecting" ||
            stage === "validating") && (
            <>
              <FileDropzone
                key={stage}
                stage={stage}
                openFilePicker={openFilePicker}
                handleFileSelected={handleFileSelected}
                fileInputRef={fileInputRef}
              />

              <div className="flex items-center justify-between">
                <p className="text-muted-foreground text-xs">
                  {t`Archives are extracted securely on our servers.`}
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    reset();
                    closeModal();
                  }}
                  text={t`Cancel`}
                />
              </div>
            </>
          )}

          {stage === "uploading" && (
            <UploadingStage
              fileName={fileName}
              fileSize={fileSize}
              uploadPercent={uploadPercent}
              uploadPaused={uploadPaused}
              resumeUpload={resumeUpload}
              pauseUpload={pauseUpload}
              cancelUpload={cancelUpload}
            />
          )}

          {(stage === "uploaded" || stage === "extracting") && (
            <ExtractingStage
              fileName={fileName}
              stage={stage}
              job={job}
              progressPercent={progressPercent}
              extractedCount={extractedCount}
              totalCount={totalCount}
              cancelJob={cancelJob}
            />
          )}

          {stage === "completed" && (
            <CompletedStage
              extractedCount={extractedCount}
              reset={reset}
              closeModal={closeModal}
            />
          )}

          {stage === "partial" && job && (
            <PartialStage
              job={job}
              extractedCount={extractedCount}
              reset={reset}
              closeModal={closeModal}
            />
          )}

          {stage === "failed" && (
            <FailedStage
              error={error}
              job={job}
              retryUpload={retryUpload}
              retryJob={retryJob}
              discardUpload={discardUpload}
              reset={reset}
              closeModal={closeModal}
            />
          )}

          {stage === "cancelled" && (
            <CancelledStage reset={reset} closeModal={closeModal} />
          )}
        </DialogSection>
      </DialogContent>
    </Dialog>
  );
}
