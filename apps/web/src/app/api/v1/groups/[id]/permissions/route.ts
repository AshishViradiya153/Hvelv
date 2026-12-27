import { withGateway } from "@/features/auth/server";
import {
  getGroupPermissionsV1,
  updateGroupPermissionsV1,
} from "@/lib/api/handlers/groups/[groupId]/permissions/handlers";

export const GET = withGateway(getGroupPermissionsV1, {
  endpoint: "GET /v1/groups/:id/permissions",
  bucket: "groups",
});

export const PATCH = withGateway(updateGroupPermissionsV1, {
  endpoint: "PATCH /v1/groups/:id/permissions",
  bucket: "groups",
});
