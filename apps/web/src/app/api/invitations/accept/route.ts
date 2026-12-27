import { withAuth } from "@/features/auth/server";
import { acceptInvitation } from "@/lib/api/handlers/invitations/accept/handlers";

export const POST = withAuth(acceptInvitation, {
  requireIdempotencyKey: true,
  scope: "user",
});
