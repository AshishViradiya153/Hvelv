import { withGateway } from "@/features/auth/server";
import { getGroupDetailV1 } from "@/lib/api/handlers/groups/[groupId]/handlers";

export const GET = withGateway(getGroupDetailV1, {
  endpoint: "GET /v1/groups/:id/detail",
  bucket: "groups",
});
