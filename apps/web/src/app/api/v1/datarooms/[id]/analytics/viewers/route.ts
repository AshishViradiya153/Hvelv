import { listRoomViewersV1 } from "@/features/analytics/server";
import { withGateway } from "@/features/auth/server";

export const GET = withGateway(listRoomViewersV1, {
  endpoint: "GET /v1/datarooms/:id/analytics/viewers",
  bucket: "analytics",
});
