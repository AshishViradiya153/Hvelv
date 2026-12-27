import { withGateway } from "@/features/auth/server";
import { createLinkV1, listLinksV1 } from "@/features/links/server";

export const GET = withGateway(listLinksV1, {
  endpoint: "GET /v1/links",
  bucket: "links",
});

export const POST = withGateway(createLinkV1, {
  endpoint: "POST /v1/links",
  bucket: "links",
  requireIdempotencyKey: true,
});
