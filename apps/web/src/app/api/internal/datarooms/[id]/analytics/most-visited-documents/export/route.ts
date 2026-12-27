import { withGateway } from "@/features/auth/server";
import { getMostVisitedExportV1 } from "@/lib/api/handlers/datarooms/[id]/analytics/most-visited-documents/export/handlers";

export const maxDuration = 300;

export const GET = withGateway(getMostVisitedExportV1, {
  endpoint: "GET /v1/datarooms/:id/analytics/most-visited-documents/export",
  bucket: "exports",
});
