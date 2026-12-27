import { withGateway } from "@/features/auth/server";
import { getVersionBreakdownV1 } from "@/lib/api/handlers/documents/[documentId]/version/[versionNumber]/breakdown/handlers";

export const GET = withGateway(getVersionBreakdownV1, {
  endpoint: "GET /v1/documents/:id/version/:versionNumber/breakdown",
  bucket: "analytics",
});
