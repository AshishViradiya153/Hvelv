import { withGateway } from "@/features/auth/server";
import { getViewersExportV1 } from "@/lib/api/handlers/datarooms/[id]/analytics/viewers/export/handlers";

export const maxDuration = 300;

export const GET = withGateway(getViewersExportV1, {
  endpoint: "GET /v1/datarooms/:id/analytics/viewers/export",
  bucket: "exports",
});
