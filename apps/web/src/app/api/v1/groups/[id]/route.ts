import { withGateway } from "@/features/auth/server";
import {
  deleteGroupV1,
  getGroupV1,
  updateGroupV1,
} from "@/features/sharing/server";

export const GET = withGateway(getGroupV1, {
  endpoint: "GET /v1/groups/:id",
  bucket: "groups",
});

export const PATCH = withGateway(updateGroupV1, {
  endpoint: "PATCH /v1/groups/:id",
  bucket: "groups",
});

export const DELETE = withGateway(deleteGroupV1, {
  endpoint: "DELETE /v1/groups/:id",
  bucket: "groups",
});
