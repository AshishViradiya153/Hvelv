import { withGateway } from "@/features/auth/server";
import { getRoomTasksV1 } from "@/lib/api/handlers/datarooms/[id]/tasks/handlers";

export const GET = withGateway(getRoomTasksV1, {
  endpoint: "GET /v1/datarooms/:id/tasks",
  bucket: "datarooms",
});
