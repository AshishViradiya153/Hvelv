import { withGateway } from "@/features/auth/server";
import { createDocumentsBulkV1 } from "@/lib/api/handlers/documents/bulk/handlers";

export const POST = withGateway(createDocumentsBulkV1, {
  endpoint: "POST /v1/documents/bulk",
  bucket: "documents",
  requireIdempotencyKey: true,
});
