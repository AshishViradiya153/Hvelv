import { withGateway } from "@/features/auth/server";
import { deleteLinkV1, getLinkV1, updateLinkV1 } from "@/features/links/server";

export const GET = withGateway(getLinkV1, {
  endpoint: "GET /v1/links/:id",
  bucket: "links",
});

export const PATCH = withGateway(updateLinkV1, {
  endpoint: "PATCH /v1/links/:id",
  bucket: "links",
});

export const DELETE = withGateway(deleteLinkV1, {
  endpoint: "DELETE /v1/links/:id",
  bucket: "links",
});
