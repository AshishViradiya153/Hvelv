import { withGateway } from "@/features/auth/server";
import { getLinkCollectVisitsExportV1 } from "@/lib/api/handlers/collect-visits/export/handlers";

export const maxDuration = 300;

export const GET = withGateway(getLinkCollectVisitsExportV1, {
  endpoint: "GET /v1/links/:id/collect-visits/export",
  bucket: "exports",
});
