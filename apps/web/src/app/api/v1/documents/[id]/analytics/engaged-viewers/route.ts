import { withGateway } from "@/features/auth/server";
import { getEngagedViewersV1 } from "@/lib/api/handlers/documents/[documentId]/analytics/engaged-viewers/handlers";

export const GET = withGateway(getEngagedViewersV1, {
  endpoint: "GET /v1/documents/:id/analytics/engaged-viewers",
  bucket: "analytics",
});
