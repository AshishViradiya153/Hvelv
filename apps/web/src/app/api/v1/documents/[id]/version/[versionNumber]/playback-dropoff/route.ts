import { withGateway } from "@/features/auth/server";
import { getVersionPlaybackDropoffV1 } from "@/lib/api/handlers/documents/[documentId]/version/[versionNumber]/playback-dropoff/handlers";

export const GET = withGateway(getVersionPlaybackDropoffV1, {
  endpoint: "GET /v1/documents/:id/version/:versionNumber/playback-dropoff",
  bucket: "analytics",
});
