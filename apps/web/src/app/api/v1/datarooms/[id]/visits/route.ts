import { listRoomVisitsV1 } from "@/features/analytics/server";
import { withGateway } from "@/features/auth/server";

export const GET = withGateway(listRoomVisitsV1, {
  endpoint: "GET /v1/datarooms/:id/visits",
  bucket: "analytics",
});
