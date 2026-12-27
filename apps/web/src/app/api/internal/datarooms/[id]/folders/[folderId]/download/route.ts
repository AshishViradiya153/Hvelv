import { withGateway } from "@/features/auth/server";
import { downloadDataroomFolderV1 } from "@/lib/api/handlers/datarooms/[id]/folders/[folderId]/download/handlers";

export const maxDuration = 300;

export const POST = withGateway(downloadDataroomFolderV1, {
  endpoint: "POST /v1/datarooms/:id/folders/:folderId/download",
  bucket: "downloads",
  requireIdempotencyKey: true,
});
