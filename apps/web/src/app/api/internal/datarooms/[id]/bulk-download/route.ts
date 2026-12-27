import { withGateway } from "@/features/auth/server";
import { bulkDownloadDataroomV1 } from "@/lib/api/handlers/datarooms/[id]/download/bulk/handlers";

export const maxDuration = 300;

export const POST = withGateway(bulkDownloadDataroomV1, {
  endpoint: "POST /v1/datarooms/:id/bulk-download",
  bucket: "downloads",
  requireIdempotencyKey: true,
});
