import { withGateway } from "@/features/auth/server";
import { getRoomBreadcrumbsV1 } from "@/lib/api/handlers/datarooms/[id]/nodes/breadcrumb/handlers";

export const GET = withGateway(getRoomBreadcrumbsV1, {
  endpoint: "GET /v1/datarooms/:id/nodes/breadcrumb",
  bucket: "datarooms",
});
