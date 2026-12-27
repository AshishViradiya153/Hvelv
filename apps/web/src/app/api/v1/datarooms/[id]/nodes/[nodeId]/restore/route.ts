import { withGateway } from "@/features/auth/server";
import { restoreRoomNodeResourceV1 } from "@/lib/api/handlers/datarooms/[id]/nodes/roomNodeRestore";

export const POST = withGateway(restoreRoomNodeResourceV1, {
  endpoint: "POST /v1/datarooms/:id/nodes/:nodeId/restore",
  bucket: "datarooms",
  requireIdempotencyKey: true,
});
