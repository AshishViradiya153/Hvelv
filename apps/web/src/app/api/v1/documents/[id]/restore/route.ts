import { withGateway } from "@/features/auth/server";
import { restoreDocumentV1 } from "@/features/documents/server";

export const POST = withGateway(restoreDocumentV1, {
  endpoint: "POST /v1/documents/:id/restore",
  bucket: "documents",
  requireIdempotencyKey: true,
});
