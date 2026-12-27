import { withGateway } from "@/features/auth/server";
import { cancelDownloadV1 } from "@/lib/api/handlers/downloads/v1Handlers";

export const POST = withGateway(cancelDownloadV1, {
  endpoint: "POST /v1/downloads/:id/cancel",
  bucket: "downloads",
  personalExempt: true,
  requireIdempotencyKey: true,
});
