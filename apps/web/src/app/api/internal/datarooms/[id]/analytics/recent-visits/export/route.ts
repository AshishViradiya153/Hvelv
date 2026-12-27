import { withGateway } from "@/features/auth/server";
import { getRecentVisitsExportV1 } from "@/lib/api/handlers/datarooms/[id]/analytics/recent-visits/export/handlers";

export const maxDuration = 300;

export const GET = withGateway(getRecentVisitsExportV1, {
  endpoint: "GET /v1/datarooms/:id/analytics/recent-visits/export",
  bucket: "exports",
});
