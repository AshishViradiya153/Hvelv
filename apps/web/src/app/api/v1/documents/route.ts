import { withGateway } from "@/features/auth/server";
import { createDocumentV1, listDocumentsV1 } from "@/features/documents/server";

export const GET = withGateway(listDocumentsV1, {
  endpoint: "GET /v1/documents",
  bucket: "documents",
});

export const POST = withGateway(createDocumentV1, {
  endpoint: "POST /v1/documents",
  bucket: "documents",
  requireIdempotencyKey: true,
  processingTtlSeconds: 600,
});
