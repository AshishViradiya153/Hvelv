import { withGateway } from "@/features/auth/server";
import {
  deleteDownloadV1,
  getDownloadV1,
} from "@/lib/api/handlers/downloads/v1Handlers";

export const GET = withGateway(getDownloadV1, {
  endpoint: "GET /v1/downloads/:id",
  bucket: "downloads",
  personalExempt: true,
});
export const DELETE = withGateway(deleteDownloadV1, {
  endpoint: "DELETE /v1/downloads/:id",
  bucket: "downloads",
  personalExempt: true,
});
