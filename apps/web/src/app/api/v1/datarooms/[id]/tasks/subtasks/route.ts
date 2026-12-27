import { withGateway } from "@/features/auth/server";
import { getDataroomTaskSubtasksV1 } from "@/lib/api/handlers/datarooms/[id]/tasks/subtasks/handlers";

export const GET = withGateway(getDataroomTaskSubtasksV1, {
  endpoint: "GET /v1/datarooms/:id/tasks/subtasks",
  bucket: "datarooms",
});
