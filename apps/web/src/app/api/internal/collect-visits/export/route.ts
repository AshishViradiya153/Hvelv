import { withGateway } from "@/features/auth/server";
import { getCollectVisitsExportV1 } from "@/lib/api/handlers/collect-visits/export/handlers";

export const maxDuration = 300;

export const GET = withGateway(getCollectVisitsExportV1, {
  endpoint: "GET /v1/collect-visits/export",
  bucket: "exports",
});
