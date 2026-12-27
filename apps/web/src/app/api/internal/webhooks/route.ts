import { withGateway } from "@/features/auth/server";
import { createWebhookV1 } from "@/features/organization/server";

// Dashboard-only webhook writes: never exposed on the public v1 surface.
export const POST = withGateway(createWebhookV1, {
  endpoint: "POST /v1/webhooks",
  bucket: "webhooks",
  requireIdempotencyKey: true,
});
