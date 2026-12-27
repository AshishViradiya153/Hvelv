import type Uppy from "@uppy/core";
import type { UppyFile } from "@uppy/core";

import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";
import { getMimeHintFromLocalFile } from "@/lib/utils/file/fileHelpers";

export type FileType = UppyFile<UploadMeta, UploadBody>;

interface FileProgressBase {
  id: string;
  name: string;
  size: number;
  progress: number;
  contentType: string | null;
}

/** Discriminated by status: only the error variant carries a message. */
export type FileProgress =
  | (FileProgressBase & {
      status:
        | "pending"
        | "uploading"
        | "paused"
        | "processing"
        | "complete"
        | "cancelled";
    })
  | (FileProgressBase & { status: "error"; error: string });

export type FilterType =
  "all" | "uploaded" | "uploading" | "failed" | "cancelled";

export function createFileProgress(
  file: FileType,
  unknownFileLabel: string,
  isProcessing: boolean,
  uploadFailedLabel: string,
): FileProgress {
  let progress = 0;
  if (
    typeof file.progress.bytesUploaded === "number" &&
    typeof file.progress.bytesTotal === "number" &&
    file.progress.bytesTotal > 0
  ) {
    progress = Math.round(
      (file.progress.bytesUploaded / file.progress.bytesTotal) * 100,
    );
  }

  let status: FileProgress["status"] = "pending";
  if (file.progress.uploadComplete) {
    status = isProcessing ? "processing" : "complete";
  } else if (file.error) {
    status = "error";
  } else if (file.isPaused) {
    status = "paused";
  } else if (file.progress.uploadStarted) {
    status = "uploading";
  }

  const errorMessage = file.error
    ? typeof file.error === "string"
      ? file.error
      : String(file.error)
    : undefined;

  const base: FileProgressBase = {
    id: file.id,
    name: file.name || unknownFileLabel,
    size: file.size || 0,
    progress,
    contentType: getMimeHintFromLocalFile({
      name: file.name || "",
      type: file.type,
    }),
  };

  if (status === "error") {
    return { ...base, status, error: errorMessage ?? uploadFailedLabel };
  }
  return { ...base, status };
}

const PROCESSING_KEY = "isProcessingDocuments";

export function isUploadProcessing(
  uppy: Uppy<UploadMeta, UploadBody>,
): boolean {
  return uppy.getState()[PROCESSING_KEY] === true;
}

export function setUploadProcessing(
  uppy: Uppy<UploadMeta, UploadBody>,
  next: boolean,
): void {
  uppy.setState({ [PROCESSING_KEY]: next });
}
