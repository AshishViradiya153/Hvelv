import { withGateway } from "@/features/auth/server";
import { destroyRoomNodeResourceV1 } from "@/lib/api/handlers/datarooms/[id]/nodes/roomNodeDestroy";

export const POST = withGateway(destroyRoomNodeResourceV1, {
  endpoint: "POST /v1/datarooms/:id/nodes/:nodeId/destroy",
  bucket: "datarooms",
  requireIdempotencyKey: true,
});
