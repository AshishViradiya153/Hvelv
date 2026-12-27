import { withGateway } from "@/features/auth/server";
import { createUploadV1, UPLOAD_REPLAY_TTL } from "@/features/documents/server";

export const POST = withGateway(createUploadV1, {
  endpoint: "POST /v1/uploads",
  bucket: "documents",
  requireIdempotencyKey: true,
  resultTtlSeconds: UPLOAD_REPLAY_TTL,
});
