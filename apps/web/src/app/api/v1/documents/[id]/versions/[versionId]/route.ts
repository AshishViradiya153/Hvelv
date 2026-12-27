import { withGateway } from "@/features/auth/server";
import { getDocumentVersionV1 } from "@/features/documents/server";

export const GET = withGateway(getDocumentVersionV1, {
  endpoint: "GET /v1/documents/:id/versions/:versionId",
  bucket: "documents",
});
