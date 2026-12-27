import { withGateway } from "@/features/auth/server";
import { getTemplateV1 } from "@/lib/api/handlers/link-invitation-templates/[templateId]/handlers";

export const GET = withGateway(getTemplateV1, {
  endpoint: "GET /v1/link-invitation-templates/:id",
  bucket: "links",
});
