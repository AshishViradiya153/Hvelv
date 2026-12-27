import { withGateway } from "@/features/auth/server";
import { listTemplatesV1 } from "@/lib/api/handlers/link-invitation-templates/handlers";

export const GET = withGateway(listTemplatesV1, {
  endpoint: "GET /v1/link-invitation-templates",
  bucket: "links",
});
