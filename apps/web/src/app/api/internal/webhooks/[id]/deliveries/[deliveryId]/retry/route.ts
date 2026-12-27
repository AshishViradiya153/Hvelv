import { withGateway } from "@/features/auth/server";
import { retryDeliveryV1 } from "@/features/organization/server";

export const POST = withGateway(retryDeliveryV1, {
  endpoint: "POST /v1/webhooks/:id/deliveries/:deliveryId/retry",
  bucket: "webhooks",
  requireIdempotencyKey: true,
});
