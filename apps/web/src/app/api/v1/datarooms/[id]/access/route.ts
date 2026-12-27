import { withGateway } from "@/features/auth/server";
import {
  getAccessV1,
  updateDataroomAccessV1,
} from "@/lib/api/handlers/datarooms/[id]/access/handlers";

export const GET = withGateway(getAccessV1, {
  endpoint: "GET /v1/datarooms/:id/access",
  bucket: "datarooms",
});

export const POST = withGateway(updateDataroomAccessV1, {
  endpoint: "POST /v1/datarooms/:id/access",
  bucket: "datarooms",
  requireIdempotencyKey: true,
});
