import type { NextRequest } from "next/server";

import { withGateway, type ApiKeyContext } from "@/features/auth/server";
import { getAllRoomFoldersV1 } from "@/lib/api/handlers/datarooms/[id]/nodes/tree/all/handlers";
import { getFolderChildrenV1 } from "@/lib/api/handlers/datarooms/[id]/nodes/tree/children/handlers";
import { getTreeRootV1 } from "@/lib/api/handlers/datarooms/[id]/nodes/tree/root/handlers";
import type { RouteParams } from "@/lib/api/routeParams";

export const GET = withGateway(
  (request: NextRequest, context: ApiKeyContext, params: RouteParams) => {
    if (request.nextUrl.searchParams.get("all") === "1") {
      return getAllRoomFoldersV1(request, context, params);
    }
    if (request.nextUrl.searchParams.has("parentId")) {
      return getFolderChildrenV1(request, context, params);
    }
    return getTreeRootV1(request, context, params);
  },
  { endpoint: "GET /v1/datarooms/:id/nodes/tree", bucket: "datarooms" },
);
