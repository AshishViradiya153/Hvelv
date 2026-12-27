import { withGateway } from "@/features/auth/server";
import { trashNodeResourceV1 } from "@/lib/api/handlers/nodes/nodesMutationTrash";
import { updateNodeResourceV1 } from "@/lib/api/handlers/nodes/nodesMutationUpdate";

export const PATCH = withGateway(updateNodeResourceV1, {
  endpoint: "PATCH /v1/nodes/:id",
  bucket: "folders",
  requireIdempotencyKey: true,
  personalExempt: true,
});

export const DELETE = withGateway(trashNodeResourceV1, {
  endpoint: "DELETE /v1/nodes/:id",
  bucket: "folders",
  requireIdempotencyKey: true,
  personalExempt: true,
});
