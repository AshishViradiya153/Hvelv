import { withGateway } from "@/features/auth/server";
import { removeGroupMemberV1 } from "@/features/sharing/server";

export const DELETE = withGateway(removeGroupMemberV1, {
  endpoint: "DELETE /v1/groups/:id/members/:viewerId",
  bucket: "groups",
});
