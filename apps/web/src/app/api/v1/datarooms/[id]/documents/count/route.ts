import { withGateway } from "@/features/auth/server";
import { getRoomDocumentCountV1 } from "@/lib/api/handlers/datarooms/[id]/documents/handlers";

export const GET = withGateway(getRoomDocumentCountV1, {
  endpoint: "GET /v1/datarooms/:id/documents/count",
  bucket: "datarooms",
});
