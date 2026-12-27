import { withGateway } from "@/features/auth/server";
import { getViewerByIdV1 } from "@/lib/api/handlers/viewers/handlers";

export const GET = withGateway(getViewerByIdV1, {
  endpoint: "GET /v1/contacts/:viewerId/viewer",
  bucket: "viewers",
});
