import { withGateway } from "@/features/auth/server";
import { listWebhookEventsV1 } from "@/features/organization/server";

export const GET = withGateway(listWebhookEventsV1, {
  endpoint: "GET /v1/webhooks/events",
  bucket: "webhooks",
});
