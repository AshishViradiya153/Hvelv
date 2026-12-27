import { withGateway } from "@/features/auth/server";
import { trashRoomNodeResourceV1 } from "@/lib/api/handlers/datarooms/[id]/nodes/roomNodeTrash";
import { updateRoomNodeResourceV1 } from "@/lib/api/handlers/datarooms/[id]/nodes/roomNodeUpdate";

export const PATCH = withGateway(updateRoomNodeResourceV1, {
  endpoint: "PATCH /v1/datarooms/:id/nodes/:nodeId",
  bucket: "datarooms",
  requireIdempotencyKey: true,
});

export const DELETE = withGateway(trashRoomNodeResourceV1, {
  endpoint: "DELETE /v1/datarooms/:id/nodes/:nodeId",
  bucket: "datarooms",
  requireIdempotencyKey: true,
});
