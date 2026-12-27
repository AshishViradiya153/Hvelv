import { withGateway } from "@/features/auth/server";
import { createNodeResourceV1 } from "@/lib/api/handlers/nodes/nodesMutationCreate";

export const POST = withGateway(createNodeResourceV1, {
  endpoint: "POST /v1/nodes",
  bucket: "folders",
  requireIdempotencyKey: true,
});
