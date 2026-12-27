import { withGateway } from "@/features/auth/server";
import { extendDownloadV1 } from "@/lib/api/handlers/downloads/v1Handlers";

export const POST = withGateway(extendDownloadV1, {
  endpoint: "POST /v1/downloads/:id/extend",
  bucket: "downloads",
  personalExempt: true,
  requireIdempotencyKey: true,
});
