import { withGateway } from "@/features/auth/server";
import {
  IMAGE_MAX_BYTES,
  uploadImageV1,
} from "@/lib/api/handlers/upload-image/handlers";

export const maxDuration = 60;

export const POST = withGateway(uploadImageV1, {
  endpoint: "POST /v1/upload-image",
  bucket: "documents",
  requireIdempotencyKey: true,
  maxBodyBytes: IMAGE_MAX_BYTES,
});
