import { withGateway } from "@/features/auth/server";
import { getCollectVisitsV1 } from "@/lib/api/handlers/collect-visits/handlers";

export const GET = withGateway(getCollectVisitsV1, {
  endpoint: "GET /v1/collect-visits",
  bucket: "analytics",
});
