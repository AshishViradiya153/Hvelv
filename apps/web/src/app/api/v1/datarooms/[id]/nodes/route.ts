import { withGateway } from "@/features/auth/server";
import { createRoomNodeResourceV1 } from "@/lib/api/handlers/datarooms/[id]/nodes/roomNodeCreate";

export const POST = withGateway(createRoomNodeResourceV1, {
  endpoint: "POST /v1/datarooms/:id/nodes",
  bucket: "datarooms",
  requireIdempotencyKey: true,
});
