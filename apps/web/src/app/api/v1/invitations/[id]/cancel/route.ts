import { withGateway } from "@/features/auth/server";
import { cancelInvitationV1 } from "@/lib/api/handlers/invitations/cancel/handlers";

export const POST = withGateway(cancelInvitationV1, {
  endpoint: "POST /v1/invitations/:id/cancel",
  bucket: "invitations",
  requireIdempotencyKey: true,
});
