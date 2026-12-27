import "server-only";

import type { DocumentStorageType } from "@hvelv/db";

import { ApiError } from "@/lib/api/errors";
import { isExternalDocumentType } from "@/lib/constants/fileTypes";

export function assertDocumentStorage(input: {
  type?: string | null | undefined;
  key?: string | null | undefined;
  externalUri?: string | null | undefined;
  storageType: DocumentStorageType;
}): void {
  const external = isExternalDocumentType(input.type);

  if (external) {
    if (!input.externalUri) {
      throw new ApiError({
        code: "bad_request",
        message: "externalUri is required for external documents",
      });
    }
    if (input.key) {
      throw new ApiError({
        code: "bad_request",
        message: "A storage key is not allowed for external documents",
      });
    }
    if (input.storageType !== "EXTERNAL") {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid storage type",
      });
    }
    return;
  }

  if (input.externalUri) {
    throw new ApiError({
      code: "bad_request",
      message: "externalUri is only allowed for external documents",
    });
  }
  if (input.storageType !== "S3_PATH") {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid storage type",
    });
  }
}
