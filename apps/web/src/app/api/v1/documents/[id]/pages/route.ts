import { withGateway } from "@/features/auth/server";
import { getDocumentPagesV1 } from "@/lib/api/handlers/documents/[documentId]/pages/handlers";

export const GET = withGateway(getDocumentPagesV1, {
  endpoint: "GET /v1/documents/:id/pages",
  bucket: "documents",
});
