import { withGateway } from "@/features/auth/server";
import { sendTestEventV1 } from "@/features/organization/server";

export const POST = withGateway(sendTestEventV1, {
  endpoint: "POST /v1/webhooks/:id/test",
  bucket: "webhooks",
  requireIdempotencyKey: true,
});
