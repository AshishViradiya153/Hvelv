import { withGateway } from "@/features/auth/server";
import { restoreNodeResourceV1 } from "@/lib/api/handlers/nodes/nodesMutationRestore";

export const POST = withGateway(restoreNodeResourceV1, {
  endpoint: "POST /v1/nodes/:id/restore",
  bucket: "folders",
  requireIdempotencyKey: true,
  personalExempt: true,
});
