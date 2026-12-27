import { withGateway } from "@/features/auth/server";
import { generateDataroomIndexV1 } from "@/lib/api/handlers/datarooms/[id]/index-file/handlers";

export const maxDuration = 60;

export const POST = withGateway(generateDataroomIndexV1, {
  endpoint: "POST /v1/datarooms/:id/index-file",
  bucket: "datarooms",
  requireIdempotencyKey: true,
});
