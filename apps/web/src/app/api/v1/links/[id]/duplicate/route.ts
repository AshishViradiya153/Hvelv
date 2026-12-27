import { withGateway } from "@/features/auth/server";
import { duplicateLinkV1 } from "@/lib/api/handlers/links/[linkId]/duplicate";

export const POST = withGateway(duplicateLinkV1, {
  endpoint: "POST /v1/links/:id/duplicate",
  bucket: "links",
  requireIdempotencyKey: true,
});
