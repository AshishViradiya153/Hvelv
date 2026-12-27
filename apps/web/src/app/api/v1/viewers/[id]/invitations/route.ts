import { withGateway } from "@/features/auth/server";
import { listViewerInvitesV1 } from "@/lib/api/handlers/contacts/[viewerId]/invitations/handlers";

export const GET = withGateway(listViewerInvitesV1, {
  endpoint: "GET /v1/viewers/:id/invitations",
  bucket: "viewers",
});
