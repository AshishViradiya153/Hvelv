import { withGateway } from "@/features/auth/server";
import { destroyNodeResourceV1 } from "@/lib/api/handlers/nodes/nodesMutationDestroy";

export const POST = withGateway(destroyNodeResourceV1, {
  endpoint: "POST /v1/folders/:id/destroy",
  bucket: "folders",
  requireIdempotencyKey: true,
  personalExempt: true,
});
