import { withGateway } from "@/features/auth/server";
import { getViewerTargetsV1 } from "@/lib/api/handlers/datarooms/[id]/analytics/viewers/targets/handlers";

export const GET = withGateway(getViewerTargetsV1, {
  endpoint: "GET /v1/datarooms/:id/analytics/viewers/targets",
  bucket: "analytics",
});
