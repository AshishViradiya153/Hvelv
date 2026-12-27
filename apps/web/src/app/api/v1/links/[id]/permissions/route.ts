import { withGateway } from "@/features/auth/server";
import {
  getLinkPermissionsV1,
  updateLinkPermissionsV1,
} from "@/features/sharing/server";

export const GET = withGateway(getLinkPermissionsV1, {
  endpoint: "GET /v1/links/:id/permissions",
  bucket: "links",
});

export const PATCH = withGateway(updateLinkPermissionsV1, {
  endpoint: "PATCH /v1/links/:id/permissions",
  bucket: "links",
});
