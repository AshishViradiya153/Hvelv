import { withGateway } from "@/features/auth/server";
import { getWebhookV1 } from "@/features/organization/server";

export const GET = withGateway(getWebhookV1, {
  endpoint: "GET /v1/webhooks/:id",
  bucket: "webhooks",
});
