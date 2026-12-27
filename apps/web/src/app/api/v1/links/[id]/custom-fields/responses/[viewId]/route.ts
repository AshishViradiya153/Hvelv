import { withGateway } from "@/features/auth/server";
import { getLinkCustomFieldResponseV1 } from "@/lib/api/handlers/links/[linkId]/custom-fields/responses/[viewId]/handlers";

export const GET = withGateway(getLinkCustomFieldResponseV1, {
  endpoint: "GET /v1/links/:id/custom-fields/responses/:viewId",
  bucket: "analytics",
});
