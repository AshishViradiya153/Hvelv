import { withGateway } from "@/features/auth/server";
import { downloadDocumentV1 } from "@/features/documents/server";

export const GET = withGateway(downloadDocumentV1, {
  endpoint: "GET /v1/documents/:id/download",
  bucket: "documents",
  personalExempt: true,
});

export const POST = withGateway(downloadDocumentV1, {
  endpoint: "POST /v1/documents/:id/download",
  bucket: "documents",
  requireIdempotencyKey: true,
  personalExempt: true,
});
