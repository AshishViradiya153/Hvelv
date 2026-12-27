import type { NextRequest } from "next/server";

import { withGateway, type ApiKeyContext } from "@/features/auth/server";
import { getAllFoldersV1 } from "@/lib/api/handlers/nodes/tree/all/handlers";
import { getTreeChildrenV1 } from "@/lib/api/handlers/nodes/tree/children/handlers";
import { getTreeRootV1 } from "@/lib/api/handlers/nodes/tree/root/handlers";

export const GET = withGateway(
  (request: NextRequest, context: ApiKeyContext) => {
    if (request.nextUrl.searchParams.get("all") === "1") {
      return getAllFoldersV1(request, context);
    }
    if (request.nextUrl.searchParams.has("parentId")) {
      return getTreeChildrenV1(request, context);
    }
    return getTreeRootV1(request, context);
  },
  { endpoint: "GET /v1/folders/tree", bucket: "folders" },
);
