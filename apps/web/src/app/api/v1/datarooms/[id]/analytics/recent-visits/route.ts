import { withGateway } from "@/features/auth/server";
import { getRecentVisitsV1 } from "@/lib/api/handlers/datarooms/[id]/analytics/recent-visits/handlers";

export const GET = withGateway(getRecentVisitsV1, {
  endpoint: "GET /v1/datarooms/:id/analytics/recent-visits",
  bucket: "analytics",
});
