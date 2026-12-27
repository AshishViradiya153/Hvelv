import "server-only";

import type {
  ViewerDetail as ViewerDetailDto,
  Viewer as ViewerDto,
} from "@hvelv/shared/api/schemas/viewers";

import type { Viewer } from "@/features/content/server/queries/viewers";
import type { ViewerDetail } from "@/features/content/server/queries/viewers/viewer";

// The viewer contract lives in @hvelv/shared/api/schemas/viewers; this module
// keeps the server-side serializers typed against it.

export function toViewer(viewer: Viewer): ViewerDto {
  return {
    id: viewer.id,
    email: viewer.email,
    verified: viewer.verified,
    invitedAt: viewer.invitedAt?.toISOString() ?? null,
    isInternal: viewer.isInternal,
    isArchived: viewer.isArchived,
    viewsCount: viewer._count.views,
    uploadsCount: viewer._count.uploads,
    lastActivity: viewer.lastActivity?.toISOString() ?? null,
    lastViewerName: viewer.lastViewerName,
    createdAt: viewer.createdAt.toISOString(),
    updatedAt: viewer.updatedAt.toISOString(),
  };
}

export function toViewerDetail(viewer: ViewerDetail): ViewerDetailDto {
  return {
    id: viewer.id,
    email: viewer.email,
    verified: viewer.verified,
    invitedAt: viewer.invitedAt?.toISOString() ?? null,
    isInternal: viewer.isInternal,
    isArchived: viewer.isArchived,
    viewsCount: viewer.totalViews,
    lastActivity: viewer.lastActivity?.toISOString() ?? null,
    lastViewerName: viewer.lastViewerName,
    createdAt: viewer.createdAt.toISOString(),
    updatedAt: viewer.updatedAt.toISOString(),
  };
}
