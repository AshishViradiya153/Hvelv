import { withAuth } from "@/features/auth/server";
import { listIncomingInvitations } from "@/lib/api/handlers/invitations/incoming/handlers";

export const GET = withAuth(listIncomingInvitations, { scope: "user" });
