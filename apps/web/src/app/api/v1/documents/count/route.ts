import { withGateway } from "@/features/auth/server";
import { getOrgDocumentCountV1 } from "@/lib/api/handlers/documents/handlers";

export const GET = withGateway(getOrgDocumentCountV1, {
  endpoint: "GET /v1/documents/count",
  bucket: "documents",
});
