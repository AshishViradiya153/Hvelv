import { listLinkVisitsV1 } from "@/features/analytics/server";
import { withGateway } from "@/features/auth/server";

export const GET = withGateway(listLinkVisitsV1, {
  endpoint: "GET /v1/links/:id/visits",
  bucket: "analytics",
});
