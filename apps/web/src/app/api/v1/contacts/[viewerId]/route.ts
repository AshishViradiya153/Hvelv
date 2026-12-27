import { withGateway } from "@/features/auth/server";
import { getViewerVisitsV1 } from "@/lib/api/handlers/contacts/[viewerId]/handlers";

export const GET = withGateway(getViewerVisitsV1, {
  endpoint: "GET /v1/contacts/:viewerId",
  bucket: "viewers",
});
