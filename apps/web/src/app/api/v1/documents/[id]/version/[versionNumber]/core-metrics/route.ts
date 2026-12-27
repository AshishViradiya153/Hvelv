import { withGateway } from "@/features/auth/server";
import { getVersionCoreMetricsV1 } from "@/lib/api/handlers/documents/[documentId]/version/[versionNumber]/core-metrics/handlers";

export const GET = withGateway(getVersionCoreMetricsV1, {
  endpoint: "GET /v1/documents/:id/version/:versionNumber/core-metrics",
  bucket: "analytics",
});
