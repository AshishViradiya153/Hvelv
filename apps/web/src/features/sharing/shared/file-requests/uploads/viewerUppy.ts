"use client";

import Uppy, { type UppyFile } from "@uppy/core";
import DropTarget from "@uppy/drop-target";
import ScreenCapture from "@uppy/screen-capture";
import Tus from "@uppy/tus";
import { toast } from "sonner";

import { setupPlanFileGate, type PlanFileMsgs } from "@/features/billing";
import { tusTransport } from "@/hooks/upload/tusTransport";
import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import { isNestedPath } from "@/lib/utils/upload/paths";
import {
  MAX_FILES_BATCH,
  setupUploadValidation,
  toUppyAllowedFileTypes,
} from "@/lib/utils/upload/uppyLimits";

type FolderDisabledMessages = {
  title: string;
  description: string;
};

function webkitPathImpliesNestedTree(path: string): boolean {
  return isNestedPath(path);
}

function webkitPathIsNested(file: UppyFile<UploadMeta, UploadBody>): boolean {
  const data = file.data;
  if (!(data instanceof File)) return false;
  return webkitPathImpliesNestedTree(data.webkitRelativePath);
}

const RESPONSE_TEXT_MARKER = "response text:";

function serverErrorFromTusMessage(message: string): string | null {
  const marker = RESPONSE_TEXT_MARKER;
  const index = message.indexOf(marker);
  if (index === -1) return null;
  const tail = message.slice(index + marker.length).trim();
  const end = tail.lastIndexOf("}");
  if (end === -1) return null;
  const start = tail.indexOf("{");
  if (start === -1 || start > end) return null;
  try {
    const body: unknown = JSON.parse(tail.slice(start, end + 1));
    const message = readRestErrorBody(body, 0, "").message.trim();
    return message || null;
  } catch {
    return null;
  }
}

export function firstFailedUploadMessage<
  M extends Record<string, unknown>,
  B extends Record<string, unknown>,
>(failed: UppyFile<M, B>[]): string {
  const firstError = failed[0]?.error;
  const firstErrorValue: unknown = firstError;
  const rawMessage =
    firstErrorValue !== null &&
    typeof firstErrorValue === "object" &&
    "message" in firstErrorValue
      ? firstErrorValue.message
      : undefined;
  const message = (
    typeof firstErrorValue === "string"
      ? firstErrorValue
      : typeof rawMessage === "string"
        ? rawMessage
        : ""
  ).trim();
  return serverErrorFromTusMessage(message) ?? message;
}

export function stampUploadBatchId(uppy: Uppy<UploadMeta, UploadBody>): string {
  const batchId = crypto.randomUUID();
  for (const file of uppy.getFiles()) {
    uppy.setFileMeta(file.id, { uploadBatchId: batchId });
  }
  return batchId;
}

export function clearUpdateMeta(uppy: Uppy<UploadMeta, UploadBody>): void {
  for (const file of uppy.getFiles()) {
    if (file.meta.replaceDocumentId || file.meta.updateMode) {
      uppy.setFileMeta(file.id, {
        replaceDocumentId: "",
        updateMode: null,
      });
    }
  }
}

export function clearFiles(uppy: Uppy<UploadMeta, UploadBody>): void {
  for (const file of uppy.getFiles()) {
    uppy.removeFile(file.id);
  }
}

export function fileImpliesFolder(
  file: UppyFile<UploadMeta, UploadBody>,
): boolean {
  return webkitPathIsNested(file);
}

export function stampUpdateMeta(
  uppy: Uppy<UploadMeta, UploadBody>,
  input: {
    replaceDocumentId: string;
    updateMode: "replace" | "version";
  },
): void {
  for (const file of uppy.getFiles()) {
    uppy.setFileMeta(file.id, {
      replaceDocumentId: input.replaceDocumentId,
      updateMode: input.updateMode,
      relativePath: "",
      targetParentId: "",
    });
  }
}

export function stampBoardItemId(
  uppy: Uppy<UploadMeta, UploadBody>,
  boardItemId: string | null,
): void {
  // setFileMeta merges, so clearing must write null (the server reads the
  // stringified "null" as absent).
  for (const file of uppy.getFiles()) {
    uppy.setFileMeta(file.id, { boardItemId });
  }
}

export function stampTargetParentId(
  uppy: Uppy<UploadMeta, UploadBody>,
  targetParentId: string | null,
): void {
  for (const file of uppy.getFiles()) {
    uppy.setFileMeta(file.id, {
      ...(file.meta as UploadMeta),
      targetParentId: targetParentId ?? "",
    });
  }
}

export function uploadBatchIdFromFiles(
  files: UppyFile<UploadMeta, UploadBody>[],
): string | null {
  for (const file of files) {
    const id = file.meta.uploadBatchId?.trim();
    if (id) return id;
  }
  return null;
}

async function flushUploadBatchClient(
  linkId: string,
  batchId: string,
): Promise<{ sent: boolean; retryable: boolean }> {
  let res: Response;
  try {
    res = await fetch(`/api/file-request/${linkId}/upload-notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ batchId }),
    });
  } catch {
    return { sent: false, retryable: true };
  }
  if (!res.ok) {
    // Deterministic 4xx will not heal on retry; 429/408/5xx may.
    return {
      sent: false,
      retryable: res.status >= 500 || res.status === 429 || res.status === 408,
    };
  }
  const data: unknown = await res.json().catch(() => null);
  const sent =
    typeof data === "object" &&
    data !== null &&
    "sent" in data &&
    data.sent === true;
  return { sent, retryable: false };
}

export async function flushUploadBatchWithRetry(
  linkId: string,
  batchId: string,
  attempts = 3,
  delayMillis = 500,
): Promise<boolean> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const outcome = await flushUploadBatchClient(linkId, batchId);
    if (outcome.sent) return true;
    if (!outcome.retryable || attempt + 1 >= attempts) return false;
    await new Promise((r) => setTimeout(r, delayMillis));
  }
  return false;
}

export function createUppy(options: {
  tusEndpoint: string;
  dropTarget?: HTMLElement | null | undefined;
  allowFolderUpload?: boolean | undefined;
  folderDisabledToast?: FolderDisabledMessages | undefined;
  /** Plan allowlist; with `messages`, installs viewer (toast-only) gate. */
  extensions?: readonly string[] | undefined;
  maxFileSize?: number | undefined;
  onPlanFileToast?: ((title: string, description?: string) => void) | undefined;
  messages?: PlanFileMsgs | undefined;
}): {
  uppy: Uppy<UploadMeta, UploadBody>;
  dispose: () => void;
  setPlanExtensions: (extensions: readonly string[]) => void;
} {
  const uppy = new Uppy<UploadMeta, UploadBody>({
    restrictions: {
      maxNumberOfFiles: MAX_FILES_BATCH,
      ...(options.extensions != null
        ? { allowedFileTypes: toUppyAllowedFileTypes(options.extensions) }
        : {}),
      ...(options.maxFileSize != null && options.maxFileSize > 0
        ? { maxFileSize: options.maxFileSize }
        : {}),
    },
    autoProceed: false,
  }).use(Tus, tusTransport(options.tusEndpoint));

  const allowFolderUpload = options.allowFolderUpload !== false;

  uppy.on("file-added", (file) => {
    const rel =
      file.data instanceof File ? file.data.webkitRelativePath.trim() : "";
    if (!rel) return;
    if (!allowFolderUpload && webkitPathImpliesNestedTree(rel)) return;
    if (file.meta.relativePath === rel) return;
    uppy.setFileMeta(file.id, { relativePath: rel });
  });

  if (!allowFolderUpload) {
    uppy.on("files-added", (added) => {
      const nested = added.filter(webkitPathIsNested);
      if (nested.length === 0) return;
      for (const file of nested) {
        uppy.removeFile(file.id);
      }
      if (options.folderDisabledToast) {
        toast.error(options.folderDisabledToast.title, {
          description: options.folderDisabledToast.description,
        });
      }
    });
  }

  if (typeof window !== "undefined" && !uppy.getPlugin("ScreenCapture")) {
    uppy.use(ScreenCapture);
  }

  if (options.dropTarget) {
    uppy.use(DropTarget, { target: options.dropTarget });
  }

  const disposeValidation = setupUploadValidation(uppy);

  let disposePlanTypes: (() => void) | undefined;
  const mountPlanGate = (extensions: readonly string[]) => {
    disposePlanTypes?.();
    disposePlanTypes = undefined;
    if (options.extensions == null || !options.messages) return;
    // setupPlanFileGate writes allowedFileTypes itself; no second write.
    disposePlanTypes = setupPlanFileGate(uppy, {
      extensions,
      mode: "viewer",
      messages: options.messages,
      onToast: (title, description) => {
        if (options.onPlanFileToast) {
          options.onPlanFileToast(title, description);
        } else {
          toast.error(title, description ? { description } : undefined);
        }
      },
    });
  };

  if (options.extensions != null && options.messages) {
    mountPlanGate(options.extensions);
  }

  return {
    uppy,
    dispose: () => {
      disposePlanTypes?.();
      disposeValidation();
    },
    setPlanExtensions: mountPlanGate,
  };
}

export function destroyUppy(
  uppy: Uppy<UploadMeta, UploadBody>,
  dispose: () => void,
): void {
  dispose();
  const screenCapture = uppy.getPlugin("ScreenCapture");
  screenCapture?.uninstall();
  uppy.cancelAll();
  uppy.destroy();
}
