import { withGateway } from "@/features/auth/server";
import { getBreadcrumbFoldersV1 } from "@/lib/api/handlers/nodes/breadcrumb/handlers";

export const GET = withGateway(getBreadcrumbFoldersV1, {
  endpoint: "GET /v1/nodes/breadcrumb",
  bucket: "folders",
});
