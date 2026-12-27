import { withGateway } from "@/features/auth/server";
import { getDocumentVisitRoomsV1 } from "@/lib/api/handlers/documents/[documentId]/visit-rooms/handlers";

export const GET = withGateway(getDocumentVisitRoomsV1, {
  endpoint: "GET /v1/documents/:id/visit-rooms",
  bucket: "analytics",
});
