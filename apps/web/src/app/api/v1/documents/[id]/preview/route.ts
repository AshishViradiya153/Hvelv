import { withGateway } from "@/features/auth/server";
import { getDocumentPreviewV1 } from "@/lib/api/handlers/documents/[documentId]/preview/handlers";

export const maxDuration = 300;

export const GET = withGateway(getDocumentPreviewV1, {
  endpoint: "GET /v1/documents/:id/preview",
  bucket: "documents",
  allowSessionCookie: true,
});
