import { withGateway } from "@/features/auth/server";
import { getVersionAvgPageDurationV1 } from "@/lib/api/handlers/documents/[documentId]/version/[versionNumber]/average-page-duration/handlers";

export const GET = withGateway(getVersionAvgPageDurationV1, {
  endpoint:
    "GET /v1/documents/:id/version/:versionNumber/average-page-duration",
  bucket: "analytics",
});
