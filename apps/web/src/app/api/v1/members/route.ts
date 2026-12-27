import { withGateway } from "@/features/auth/server";
import {
  inviteMemberV1,
  listMembersV1,
} from "@/lib/api/handlers/members/handlers";

export const GET = withGateway(listMembersV1, {
  endpoint: "GET /v1/members",
  bucket: "members",
});

export const POST = withGateway(inviteMemberV1, {
  endpoint: "POST /v1/members",
  bucket: "members",
  requireIdempotencyKey: true,
});
