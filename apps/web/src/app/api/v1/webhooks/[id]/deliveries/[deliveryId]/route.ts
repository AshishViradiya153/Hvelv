import { withGateway } from "@/features/auth/server";
import { getWebhookDeliveryV1 } from "@/features/organization/server";

export const GET = withGateway(getWebhookDeliveryV1, {
  endpoint: "GET /v1/webhooks/:id/deliveries/:deliveryId",
  bucket: "webhooks",
});
