import { withGateway } from "@/features/auth/server";
import { rotateWebhookSecretV1 } from "@/features/organization/server";

export const POST = withGateway(rotateWebhookSecretV1, {
  endpoint: "POST /v1/webhooks/:id/rotate-secret",
  bucket: "webhooks",
  requireIdempotencyKey: true,
});
