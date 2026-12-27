import { withGateway } from "@/features/auth/server";
import { revokeDownloadV1 } from "@/lib/api/handlers/downloads/v1Handlers";

export const POST = withGateway(revokeDownloadV1, {
  endpoint: "POST /v1/downloads/:id/revoke",
  bucket: "downloads",
  personalExempt: true,
  requireIdempotencyKey: true,
});
