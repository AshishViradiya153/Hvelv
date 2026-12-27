import { withGateway } from "@/features/auth/server";
import { listRoomContentV1 } from "@/lib/api/handlers/datarooms/[id]/content/handlers";
import { addDataroomDocumentsV1 } from "@/lib/api/handlers/datarooms/[id]/documents/handlers";

export const GET = withGateway(listRoomContentV1, {
  endpoint: "GET /v1/datarooms/:id/documents",
  bucket: "datarooms",
});

export const POST = withGateway(addDataroomDocumentsV1, {
  endpoint: "POST /v1/datarooms/:id/documents",
  bucket: "datarooms",
  requireIdempotencyKey: true,
});
