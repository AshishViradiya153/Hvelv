import { withGateway } from "@/features/auth/server";
import {
  addDocumentVersionV1,
  listDocumentVersionsV1,
} from "@/features/documents/server";

export const GET = withGateway(listDocumentVersionsV1, {
  endpoint: "GET /v1/documents/:id/versions",
  bucket: "documents",
});

export const POST = withGateway(addDocumentVersionV1, {
  endpoint: "POST /v1/documents/:id/versions",
  bucket: "documents",
  requireIdempotencyKey: true,
  processingTtlSeconds: 600,
});
