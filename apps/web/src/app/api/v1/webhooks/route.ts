import { withGateway } from "@/features/auth/server";
import { listWebhooksV1 } from "@/features/organization/server";

export const GET = withGateway(listWebhooksV1, {
  endpoint: "GET /v1/webhooks",
  bucket: "webhooks",
});
