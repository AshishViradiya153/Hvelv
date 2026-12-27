import { withGateway } from "@/features/auth/server";
import { createExportV1 } from "@/lib/api/handlers/exports/handlers";

export const maxDuration = 300;

export const POST = withGateway(createExportV1, {
  endpoint: "POST /v1/exports",
  bucket: "exports",
  requireIdempotencyKey: true,
});
