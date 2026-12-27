import { withGateway } from "@/features/auth/server";
import { getLinkPermissionsV1 } from "@/lib/api/handlers/datarooms/[id]/links/[linkId]/permissions/handlers";

export const GET = withGateway(getLinkPermissionsV1, {
  endpoint: "GET /v1/datarooms/:id/links/:linkId/permissions",
  bucket: "datarooms",
});
