import { withGateway } from "@/features/auth/server";
import { downloadFolderV1 } from "@/lib/api/handlers/folders/[folderId]/download/handlers";

export const maxDuration = 300;

export const POST = withGateway(downloadFolderV1, {
  endpoint: "POST /v1/folders/:id/download",
  bucket: "folders",
  requireIdempotencyKey: true,
  personalExempt: true,
});
