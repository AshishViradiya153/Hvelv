import { withAuth } from "@/features/auth/server";
import { declineInvitation } from "@/lib/api/handlers/invitations/decline/handlers";

export const POST = withAuth(declineInvitation, {
  requireIdempotencyKey: true,
  scope: "user",
});
