import { withGateway } from "@/features/auth/server";
import { bulkDeleteDownloadsV1 } from "@/lib/api/handlers/downloads/v1Handlers";

export const POST = withGateway(bulkDeleteDownloadsV1, {
  endpoint: "POST /v1/downloads/bulk-delete",
  bucket: "downloads",
  personalExempt: true,
  requireIdempotencyKey: true,
});
