import { withGateway } from "@/features/auth/server";
import {
  removeMemberV1,
  updateMemberRoleV1,
} from "@/lib/api/handlers/members/handlers";

export const PATCH = withGateway(updateMemberRoleV1, {
  endpoint: "PATCH /v1/members/:id",
  bucket: "members",
});

export const DELETE = withGateway(removeMemberV1, {
  endpoint: "DELETE /v1/members/:id",
  bucket: "members",
});
