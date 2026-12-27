import { withGateway } from "@/features/auth/server";
import { restoreFolderV1 } from "@/features/folders/server";

export const POST = withGateway(restoreFolderV1, {
  endpoint: "POST /v1/folders/:id/restore",
  bucket: "folders",
  requireIdempotencyKey: true,
});
