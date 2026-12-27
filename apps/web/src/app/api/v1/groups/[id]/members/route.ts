import { withGateway } from "@/features/auth/server";
import {
  addGroupMemberV1,
  listGroupMembersV1,
} from "@/features/sharing/server";

export const GET = withGateway(listGroupMembersV1, {
  endpoint: "GET /v1/groups/:id/members",
  bucket: "groups",
});

export const POST = withGateway(addGroupMemberV1, {
  endpoint: "POST /v1/groups/:id/members",
  bucket: "groups",
  requireIdempotencyKey: true,
});
