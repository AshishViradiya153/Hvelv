import { withGateway } from "@/features/auth/server";
import { getVersionViewsOverTimeV1 } from "@/lib/api/handlers/documents/[documentId]/version/[versionNumber]/views-over-time/handlers";

export const GET = withGateway(getVersionViewsOverTimeV1, {
  endpoint: "GET /v1/documents/:id/version/:versionNumber/views-over-time",
  bucket: "analytics",
});
