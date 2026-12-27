import { withGateway } from "@/features/auth/server";
import { getDataroomTaskCommentsV1 } from "@/lib/api/handlers/datarooms/[id]/tasks/comments/handlers";

export const GET = withGateway(getDataroomTaskCommentsV1, {
  endpoint: "GET /v1/datarooms/:id/tasks/comments",
  bucket: "datarooms",
});
