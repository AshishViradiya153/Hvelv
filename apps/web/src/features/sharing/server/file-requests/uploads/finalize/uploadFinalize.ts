import "server-only";

import type { StorageTarget } from "@hvelv/object-storage";

import { type FileRequestUploadContext } from "@/features/sharing/server/file-requests/uploads/uploadSharedHelpers";

import {
  type FinalizeFailure,
  type FinalizeSuccess,
} from "../uploadSharedTypes";
import { finalizeFileRequestCreate } from "./uploadFinalizeCreate";
import { finalizeFileRequestUpdate } from "./uploadFinalizeUpdate";

export async function finalizeFileRequestUpload(
  context: FileRequestUploadContext,
  input: {
    fileName: string;
    contentType: string;
    fileSize: number;
    objectKey: string;
    storageTarget?: StorageTarget | undefined;
    uploadedByViewerId?: string | null | undefined;
    viewId?: string | null | undefined;
    relativePath?: string | null | undefined;
    uploadBatchId?: string | null | undefined;
    replaceDocumentId?: string | null | undefined;
    updateMode?: "replace" | "version" | null | undefined;
    targetParentId?: string | null | undefined;
    boardItemId?: string | null | undefined;
  },
): Promise<FinalizeSuccess | FinalizeFailure> {
  const replaceDocumentId = input.replaceDocumentId?.trim() || null;
  if (replaceDocumentId) {
    if (input.updateMode !== "replace" && input.updateMode !== "version") {
      return {
        ok: false,
        status: 400,
        code: "bad_request",
        message: "Update mode is required when replacing a file.",
      };
    }
    return finalizeFileRequestUpdate(context, {
      ...input,
      replaceDocumentId,
      updateMode: input.updateMode,
    });
  }
  return finalizeFileRequestCreate(context, input);
}
