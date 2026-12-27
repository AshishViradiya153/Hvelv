import { withGateway } from "@/features/auth/server";
import { getOrgFolderCountV1 } from "@/lib/api/handlers/nodes/count/handlers";

export const GET = withGateway(getOrgFolderCountV1, {
  endpoint: "GET /v1/nodes/count",
  bucket: "folders",
});
