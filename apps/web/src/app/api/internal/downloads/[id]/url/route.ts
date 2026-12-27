import { withGateway } from "@/features/auth/server";
import { downloadUrlV1 } from "@/lib/api/handlers/downloads/v1Handlers";

export const GET = withGateway(downloadUrlV1, {
  endpoint: "GET /v1/downloads/:id/url",
  bucket: "downloads",
  personalExempt: true,
  requireIdempotencyKey: false,
});
