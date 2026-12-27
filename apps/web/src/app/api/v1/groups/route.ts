import { withGateway } from "@/features/auth/server";
import { createGroupV1, listGroupsV1 } from "@/features/sharing/server";

export const GET = withGateway(listGroupsV1, {
  endpoint: "GET /v1/groups",
  bucket: "groups",
});

export const POST = withGateway(createGroupV1, {
  endpoint: "POST /v1/groups",
  bucket: "groups",
  requireIdempotencyKey: true,
});
