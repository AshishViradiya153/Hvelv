import { roomMostVisitedV1 } from "@/features/analytics/server";
import { withGateway } from "@/features/auth/server";

export const GET = withGateway(roomMostVisitedV1, {
  endpoint: "GET /v1/datarooms/:id/analytics/most-visited",
  bucket: "analytics",
});
