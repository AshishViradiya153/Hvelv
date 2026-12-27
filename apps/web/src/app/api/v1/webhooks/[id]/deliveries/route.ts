import { withGateway } from "@/features/auth/server";
import { listWebhookDeliveriesV1 } from "@/features/organization/server";

export const GET = withGateway(listWebhookDeliveriesV1, {
  endpoint: "GET /v1/webhooks/:id/deliveries",
  bucket: "webhooks",
});
