import { withGateway } from "@/features/auth/server";
import {
  deleteFolderV1,
  getFolderV1,
  updateFolderV1,
} from "@/features/folders/server";

export const GET = withGateway(getFolderV1, {
  endpoint: "GET /v1/folders/:id",
  bucket: "folders",
});

// PATCH/DELETE are idempotent: Idempotency-Key is opt-in (dedupe when sent, no 400 when missing).
export const PATCH = withGateway(updateFolderV1, {
  endpoint: "PATCH /v1/folders/:id",
  bucket: "folders",
});

export const DELETE = withGateway(deleteFolderV1, {
  endpoint: "DELETE /v1/folders/:id",
  bucket: "folders",
});
