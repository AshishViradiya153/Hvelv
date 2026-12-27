import { withGateway } from "@/features/auth/server";
import { getViewUserAgentV1 } from "@/lib/api/handlers/visits/[viewId]/user-agent/handlers";

export const GET = withGateway(getViewUserAgentV1, {
  endpoint: "GET /v1/visits/:viewId/user-agent",
  bucket: "analytics",
});
