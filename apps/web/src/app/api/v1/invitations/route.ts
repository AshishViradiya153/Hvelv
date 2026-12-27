import { withGateway } from "@/features/auth/server";
import { listInvitationsV1 } from "@/lib/api/handlers/invitations/handlers";

export const GET = withGateway(listInvitationsV1, {
  endpoint: "GET /v1/invitations",
  bucket: "invitations",
});
