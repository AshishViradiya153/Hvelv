import { withGateway } from "@/features/auth/server";
import { getLinksViewsCountV1 } from "@/lib/api/handlers/links/views-count/handlers";

export const GET = withGateway(getLinksViewsCountV1, {
  endpoint: "GET /v1/links/views-count",
  bucket: "links",
});
