import { withGateway } from "@/features/auth/server";
import { getDocumentVisitsExportV1 } from "@/lib/api/handlers/documents/[documentId]/visits/export/handlers";

export const maxDuration = 300;

export const GET = withGateway(getDocumentVisitsExportV1, {
  endpoint: "GET /v1/documents/:id/visits/export",
  bucket: "exports",
});
