import { withGateway } from "@/features/auth/server";
import { restoreVersionV1 } from "@/features/documents/server";

export const POST = withGateway(restoreVersionV1, {
  endpoint: "POST /v1/documents/:id/versions/:versionId/restore",
  bucket: "documents",
  requireIdempotencyKey: true,
});
