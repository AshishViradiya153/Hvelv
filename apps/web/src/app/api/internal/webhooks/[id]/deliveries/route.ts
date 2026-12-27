import { withGateway } from "@/features/auth/server";
import { clearWebhookDeliveriesV1 } from "@/features/organization/server";

// Dashboard-only webhook writes: never exposed on the public v1 surface.
export const DELETE = withGateway(clearWebhookDeliveriesV1, {
  endpoint: "DELETE /v1/webhooks/:id/deliveries",
  bucket: "webhooks",
});
