import { withGateway } from "@/features/auth/server";
import { createTagV1, listTagsV1 } from "@/lib/api/handlers/tags/handlers";

export const GET = withGateway(listTagsV1, {
  endpoint: "GET /v1/tags",
  bucket: "tags",
});

export const POST = withGateway(createTagV1, {
  endpoint: "POST /v1/tags",
  bucket: "tags",
  requireIdempotencyKey: true,
});
