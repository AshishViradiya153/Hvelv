import { listRoomVisitDocsV1 } from "@/features/analytics/server";
import { withGateway } from "@/features/auth/server";

export const GET = withGateway(listRoomVisitDocsV1, {
  endpoint: "GET /v1/datarooms/:id/visits/:viewId/documents",
  bucket: "analytics",
});
