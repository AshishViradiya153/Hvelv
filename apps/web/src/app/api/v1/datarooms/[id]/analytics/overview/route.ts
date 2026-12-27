import { getRoomOverviewV1 } from "@/features/analytics/server";
import { withGateway } from "@/features/auth/server";

export const GET = withGateway(getRoomOverviewV1, {
  endpoint: "GET /v1/datarooms/:id/analytics/overview",
  bucket: "analytics",
});
