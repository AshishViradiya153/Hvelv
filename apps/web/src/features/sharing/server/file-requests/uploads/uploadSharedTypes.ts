import "server-only";

import { type TusLink } from "@/features/sharing/server/file-requests/uploads/cachedTusLink";
import { type UploadVisitor } from "@/features/viewer/server";

export const PLAN_FILE_BLOCKED = "This file type is not allowed";

export type FinalizeFailure = {
  ok: false;
  status: number;
  code: string;
  message: string;
};

export type FinalizeSuccess = {
  ok: true;
  document: {
    id: string;
    name: string;
  };
};

export type ValidatedLink = {
  link: TusLink & {
    organizationId: string;
    organization: NonNullable<TusLink["organization"]>;
  };
  visitor: UploadVisitor;
};

export const msgCollectAuth =
  "Open this collect link and verify your email before uploading.";

export const msgCollectSession =
  "Your collect session expired. Refresh the page and verify your email again.";

export const msgDataroomAuth =
  "Complete the access steps for this data room link first, then try uploading again.";

export const msgPreviewUpload = "Upload is disabled in link preview.";

export type FileCheck =
  { ok: true; contentType: string; type: string | null } | FinalizeFailure;
