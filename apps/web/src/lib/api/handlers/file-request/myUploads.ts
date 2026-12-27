import { NextRequest, NextResponse } from "next/server";

import { pageParamsFromSearch } from "@hvelv/shared/lib/listParams";

import { viewerLinkQuota } from "@/features/sharing/server/file-requests/destination/access/viewerQuotas";
import { assertViewerManage } from "@/features/sharing/server/file-requests/destination/access/viewerSubmissionAuth";
import { listOwnedContent } from "@/features/sharing/server/file-requests/destination/access/viewerSubmissionOps";
import { collectDestFromLink } from "@/features/sharing/server/file-requests/destination/targets/linkDestination";
import {
  VIEWER_UPLOADS_MAX_PER_PAGE,
  VIEWER_UPLOADS_PER_PAGE,
} from "@/features/sharing/shared/file-requests/destination/folders/viewerFolderScope";
import {
  isPublicId,
  parseParentInput,
} from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination";
import { MY_UPLOADS_Q_MAX } from "@/features/sharing/shared/file-requests/uploads/myUploads";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";

export async function listUploads(
  request: NextRequest,
  routeContext?: { params?: Promise<{ linkId: string }> | undefined },
) {
  try {
    const { linkId } = (await routeContext?.params) ?? {};
    if (!isPublicId(linkId)) {
      throw new ApiError({ code: "bad_request", message: "Invalid request" });
    }
    await enforcePublicRateLimit({
      request,
      bucket: "fr-my-uploads",
      limit: 60,
      windowSeconds: 60,
      secondaryId: linkId,
    });

    const auth = await assertViewerManage({
      request,
      linkId,
      operation: "list",
    });
    if (!auth.ok) return auth.response;

    const url = new URL(request.url);
    const { page, perPage: helperPerPage } = pageParamsFromSearch(
      url.searchParams,
      {
        defaultPerPage: VIEWER_UPLOADS_PER_PAGE,
        maxPerPage: VIEWER_UPLOADS_MAX_PER_PAGE,
      },
    );
    // Explicit perPage=0 means one result; the helper would map 0 to the default page size.
    const perPage = url.searchParams.get("perPage") === "0" ? 1 : helperPerPage;
    const q = (url.searchParams.get("q") || "").slice(0, MY_UPLOADS_Q_MAX);
    const sortParam = url.searchParams.get("sort");
    const sort = sortParam === "name" ? sortParam : "recent";
    const dirParam = url.searchParams.get("dir");
    const dir =
      dirParam === "asc" || dirParam === "desc" ? dirParam : undefined;
    const parsedParent = parseParentInput(
      url.searchParams.get("parentId") ?? "root",
    );
    if (parsedParent === undefined) {
      throw new ApiError({ code: "bad_request", message: "Invalid request" });
    }
    const parentId = parsedParent === null ? ("root" as const) : parsedParent;

    const dest = collectDestFromLink(auth.link);
    const dataRoomId = dest.dataRoomId;
    const includeFolders = dest.viewerFolderUploadEnabled;

    const [result, quota] = await Promise.all([
      listOwnedContent({
        organizationId: auth.link.organizationId,
        linkId: auth.link.id,
        viewerId: auth.viewerId,
        dataRoomId,
        destinationFolderId: dest.destinationFolderId,
        page,
        perPage,
        q: q || null,
        sort,
        dir,
        parentId: includeFolders ? parentId : undefined,
        includeFolders,
      }),
      viewerLinkQuota({
        organizationId: auth.link.organizationId,
        linkId: auth.link.id,
        viewerId: auth.viewerId,
      }),
    ]);

    return NextResponse.json({
      ...result,
      permissions: auth.link.viewerManagePermissions,
      quota,
    });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
