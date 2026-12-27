import { withGateway } from "@/features/auth/server";
import { getDataroomDetailV1 } from "@/lib/api/handlers/datarooms/[id]/handlers";

export const GET = withGateway(getDataroomDetailV1, {
  endpoint: "GET /v1/datarooms/:id/detail",
  bucket: "datarooms",
});
