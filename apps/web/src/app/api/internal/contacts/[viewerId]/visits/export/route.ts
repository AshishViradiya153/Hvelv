import { withGateway } from "@/features/auth/server";
import { getViewerVisitsExportV1 } from "@/lib/api/handlers/contacts/[viewerId]/visits/export/handlers";

export const maxDuration = 300;

export const GET = withGateway(getViewerVisitsExportV1, {
  endpoint: "GET /v1/contacts/:viewerId/visits/export",
  bucket: "exports",
});
