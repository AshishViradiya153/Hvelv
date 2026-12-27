import { withGateway } from "@/features/auth/server";
import { getRecentVisitViewersV1 } from "@/lib/api/handlers/datarooms/[id]/analytics/recent-visits/viewers/handlers";

export const GET = withGateway(getRecentVisitViewersV1, {
  endpoint: "GET /v1/datarooms/:id/analytics/recent-visits/viewers",
  bucket: "analytics",
});
