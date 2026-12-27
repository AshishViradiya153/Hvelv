import { withGateway } from "@/features/auth/server";
import { updateInvitationRoleV1 } from "@/lib/api/handlers/invitations/update-role/handlers";

export const POST = withGateway(updateInvitationRoleV1, {
  endpoint: "POST /v1/invitations/:id/role",
  bucket: "invitations",
  requireIdempotencyKey: true,
});
