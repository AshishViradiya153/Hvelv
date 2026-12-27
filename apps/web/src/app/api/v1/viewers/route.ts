import { withGateway } from "@/features/auth/server";
import { createViewerV1, listViewersV1 } from "@/features/content/server";

export const GET = withGateway(listViewersV1, {
  endpoint: "GET /v1/viewers",
  bucket: "viewers",
});
export const POST = withGateway(createViewerV1, {
  endpoint: "POST /v1/viewers",
  bucket: "viewers",
  requireIdempotencyKey: true,
});
