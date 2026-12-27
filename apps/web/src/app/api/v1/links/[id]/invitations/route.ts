import { withGateway } from "@/features/auth/server";
import { createInvitationV1 } from "@/features/sharing/server";
import { listLinkInvitationsV1 } from "@/lib/api/handlers/links/[linkId]/invitations/handlers";

export const POST = withGateway(createInvitationV1, {
  endpoint: "POST /v1/links/:id/invitations",
  bucket: "links",
  requireIdempotencyKey: true,
});

export const GET = withGateway(listLinkInvitationsV1, {
  endpoint: "GET /v1/links/:id/invitations",
  bucket: "links",
});
