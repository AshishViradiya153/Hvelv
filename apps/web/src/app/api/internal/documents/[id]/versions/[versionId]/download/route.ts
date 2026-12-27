import { withGateway } from "@/features/auth/server";
import { downloadVersionV1 } from "@/features/documents/server";

export const GET = withGateway(downloadVersionV1, {
  endpoint: "GET /v1/documents/:id/versions/:versionId/download",
  bucket: "documents",
  personalExempt: true,
});

export const POST = withGateway(downloadVersionV1, {
  endpoint: "POST /v1/documents/:id/versions/:versionId/download",
  bucket: "documents",
  requireIdempotencyKey: true,
  personalExempt: true,
});
