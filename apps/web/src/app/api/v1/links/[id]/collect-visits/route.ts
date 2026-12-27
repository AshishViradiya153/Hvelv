import { withGateway } from "@/features/auth/server";
import { getLinkCollectVisitsV1 } from "@/lib/api/handlers/collect-visits/handlers";

export const GET = withGateway(getLinkCollectVisitsV1, {
  endpoint: "GET /v1/links/:id/collect-visits",
  bucket: "analytics",
});
