import { withGateway } from "@/features/auth/server";
import { getDocumentLinkClicksV1 } from "@/lib/api/handlers/documents/[documentId]/link-clicks/handlers";

export const GET = withGateway(getDocumentLinkClicksV1, {
  endpoint: "GET /v1/documents/:id/link-clicks",
  bucket: "analytics",
});
