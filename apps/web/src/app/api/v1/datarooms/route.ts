import { withGateway } from "@/features/auth/server";
import { createDataroomV1, listDataroomsV1 } from "@/features/datarooms/server";

export const GET = withGateway(listDataroomsV1, {
  endpoint: "GET /v1/datarooms",
  bucket: "datarooms",
});

export const POST = withGateway(createDataroomV1, {
  endpoint: "POST /v1/datarooms",
  bucket: "datarooms",
  requireIdempotencyKey: true,
});
