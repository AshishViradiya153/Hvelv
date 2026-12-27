import { withGateway } from "@/features/auth/server";
import { getDocumentAnalyticsViewersV1 } from "@/lib/api/handlers/documents/[documentId]/analytics/viewers/handlers";

export const GET = withGateway(getDocumentAnalyticsViewersV1, {
  endpoint: "GET /v1/documents/:id/analytics/viewers",
  bucket: "analytics",
});
