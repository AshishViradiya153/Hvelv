import { withGateway } from "@/features/auth/server";
import {
  deleteWebhookV1,
  updateWebhookV1,
} from "@/features/organization/server";

// Dashboard-only webhook writes: never exposed on the public v1 surface.
export const PATCH = withGateway(updateWebhookV1, {
  endpoint: "PATCH /v1/webhooks/:id",
  bucket: "webhooks",
});
export const DELETE = withGateway(deleteWebhookV1, {
  endpoint: "DELETE /v1/webhooks/:id",
  bucket: "webhooks",
});
