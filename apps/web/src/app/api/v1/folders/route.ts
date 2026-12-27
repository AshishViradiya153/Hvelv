import { withGateway } from "@/features/auth/server";
import { createFolderV1, listFoldersV1 } from "@/features/folders/server";

export const GET = withGateway(listFoldersV1, {
  endpoint: "GET /v1/folders",
  bucket: "folders",
});

export const POST = withGateway(createFolderV1, {
  endpoint: "POST /v1/folders",
  bucket: "folders",
  requireIdempotencyKey: true,
});
