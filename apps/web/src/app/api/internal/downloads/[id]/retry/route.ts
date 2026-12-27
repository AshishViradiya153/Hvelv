import { withGateway } from "@/features/auth/server";
import { retryDownloadV1 } from "@/lib/api/handlers/downloads/v1Handlers";

export const POST = withGateway(retryDownloadV1, {
  endpoint: "POST /v1/downloads/:id/retry",
  bucket: "downloads",
  personalExempt: true,
  requireIdempotencyKey: true,
});
