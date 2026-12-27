import { withGateway } from "@/features/auth/server";
import { getViewLinkClicksV1 } from "@/lib/api/handlers/visits/[viewId]/link-clicks/handlers";

export const GET = withGateway(getViewLinkClicksV1, {
  endpoint: "GET /v1/visits/:viewId/link-clicks",
  bucket: "analytics",
});
