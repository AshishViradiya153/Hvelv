import { withGateway } from "@/features/auth/server";
import { getDocumentsByIdsV1 } from "@/lib/api/handlers/documents/by-ids/handlers";

export const GET = withGateway(getDocumentsByIdsV1, {
  endpoint: "GET /v1/documents/by-ids",
  bucket: "documents",
});
