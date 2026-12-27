import { withGateway } from "@/features/auth/server";
import { getDocumentByIdV1 } from "@/lib/api/handlers/documents/handlers";

export const GET = withGateway(getDocumentByIdV1, {
  endpoint: "GET /v1/documents/:id/detail",
  bucket: "documents",
});
