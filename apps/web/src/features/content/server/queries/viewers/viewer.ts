import "server-only";

import { db } from "@hvelv/db";

import { isRestrictedViewerScope, loadAccessibleAggregates } from "./index";

export interface ViewerDetail {
  id: string;
  email: string;
  verified: boolean;
  invitedAt: Date | null;
  isInternal: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
  lastViewerName: string | null;
  lastActivity: Date | null;
  totalViews: number;
}

export interface ViewerQuery {
  viewerId: string;
  organizationId: string;
  callerUserId?: string | undefined;
  callerMemberRole?: string | undefined;
  callerScope?: "ALL" | "SHARED" | undefined;
}

type ViewerDetailRow = {
  id: string;
  email: string;
  verified: boolean;
  invitedAt: Date | null;
  isInternal: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
  viewsCount: number;
  lastViewedAt: Date | null;
  Views?: Array<{ viewerName: string | null; viewedAt: Date }>;
};

export async function getViewer(
  params: ViewerQuery,
): Promise<ViewerDetail | null> {
  const {
    viewerId,
    organizationId,
    callerUserId,
    callerMemberRole,
    callerScope,
  } = params;
  const restricted = isRestrictedViewerScope({
    organizationId,
    callerUserId,
    callerMemberRole,
    callerScope,
  });

  const viewer = (await db.query.Viewer.findFirst({
    columns: {
      id: true,
      email: true,
      verified: true,
      invitedAt: true,
      isInternal: true,
      isArchived: true,
      createdAt: true,
      updatedAt: true,
      viewsCount: true,
      lastViewedAt: true,
    },
    where: { id: viewerId, organizationId },
    ...(restricted
      ? {}
      : {
          with: {
            Views: {
              columns: { viewerName: true, viewedAt: true },
              where: { isArchived: false },
              orderBy: { viewedAt: "desc" },
              limit: 1,
            },
          },
        }),
  })) as ViewerDetailRow | undefined;

  if (!viewer) {
    return null;
  }

  const aggregates = await loadAccessibleAggregates(
    organizationId,
    [viewerId],
    callerUserId,
    callerMemberRole,
    callerScope,
  );
  const aggregate = aggregates.get(viewerId);

  if (restricted) {
    if (!aggregate || (aggregate.views === 0 && aggregate.uploads === 0)) {
      return null;
    }
    return {
      id: viewer.id,
      email: viewer.email,
      verified: viewer.verified,
      invitedAt: viewer.invitedAt,
      isInternal: viewer.isInternal,
      isArchived: viewer.isArchived,
      createdAt: viewer.createdAt,
      updatedAt: viewer.updatedAt,
      lastViewerName: aggregate.lastViewerName,
      lastActivity: aggregate.lastActivity,
      totalViews: aggregate.views,
    };
  }

  if (
    callerUserId &&
    aggregate &&
    aggregate.views === 0 &&
    aggregate.uploads === 0 &&
    viewer.lastViewedAt
  ) {
    return null;
  }

  return {
    id: viewer.id,
    email: viewer.email,
    verified: viewer.verified,
    invitedAt: viewer.invitedAt,
    isInternal: viewer.isInternal,
    isArchived: viewer.isArchived,
    createdAt: viewer.createdAt,
    updatedAt: viewer.updatedAt,
    lastViewerName: viewer.Views?.[0]?.viewerName ?? null,
    lastActivity:
      (callerUserId ? aggregate?.lastActivity : null) ??
      viewer.lastViewedAt ??
      viewer.Views?.[0]?.viewedAt ??
      null,
    totalViews: callerUserId
      ? (aggregate?.views ?? viewer.viewsCount)
      : viewer.viewsCount,
  };
}
