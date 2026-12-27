import { withGateway } from "@/features/auth/server";
import { getDocumentVersionAnalyticsV1 } from "@/lib/api/handlers/documents/[documentId]/version/[versionNumber]/analytics/handlers";

export const GET = withGateway(getDocumentVersionAnalyticsV1, {
  endpoint: "GET /v1/documents/:id/version/:versionNumber/analytics",
  bucket: "analytics",
});
