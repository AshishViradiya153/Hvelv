import { withGateway } from "@/features/auth/server";
import { getLinkCustomFieldResponsesV1 } from "@/lib/api/handlers/links/[linkId]/custom-fields/responses/handlers";

export const GET = withGateway(getLinkCustomFieldResponsesV1, {
  endpoint: "GET /v1/links/:id/custom-fields/responses",
  bucket: "analytics",
});
