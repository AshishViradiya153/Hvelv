import { withGateway } from "@/features/auth/server";
import { rebalanceRoomNodesV1 } from "@/lib/api/handlers/datarooms/[id]/nodes/roomNodeRebalance";

export const POST = withGateway(rebalanceRoomNodesV1, {
  endpoint: "POST /v1/datarooms/:id/nodes/rebalance",
  bucket: "datarooms",
  requireIdempotencyKey: true,
});
