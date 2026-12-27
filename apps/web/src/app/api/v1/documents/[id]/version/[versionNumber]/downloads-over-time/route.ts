import { withGateway } from "@/features/auth/server";
import { fetchDocDownloadsOverTimeV1 } from "@/lib/api/handlers/documents/[documentId]/version/[versionNumber]/downloads-over-time/handlers";

export const GET = withGateway(fetchDocDownloadsOverTimeV1, {
  endpoint: "GET /v1/documents/:id/version/:versionNumber/downloads-over-time",
  bucket: "analytics",
});
