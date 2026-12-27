import { withGateway } from "@/features/auth/server";
import { getViewerViewIdsV1 } from "@/lib/api/handlers/documents/[documentId]/analytics/viewer-view-ids/handlers";

export const GET = withGateway(getViewerViewIdsV1, {
  endpoint: "GET /v1/documents/:id/analytics/viewer-view-ids",
  bucket: "analytics",
});
