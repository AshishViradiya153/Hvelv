import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db, eq } from "@hvelv/db";

import { parseAnalyticsDateRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import {
  clientCacheHeaders,
  isUnchanged,
  notModifiedResponse,
} from "@/lib/api/clientCache";
import type { OrganizationContext } from "@/lib/api/context";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { VIEW_CLOSED_AFTER_MS } from "@/lib/constants/cache";
import { andAll } from "@/lib/db/sqlPredicates";
import { tzFromQuery } from "@/lib/localization/tz";
import { contentEtag } from "@/lib/storage/httpEtag";
import { formatDateForTinybird } from "@/lib/utils/text/format";

/** How long a closed view's answer may be reused before it is asked for again. */
const CLOSED_VIEW_MAX_AGE_SECONDS = 60 * 60;

interface ViewVerificationOptions {
  viewId: string;
  organizationId: string;
  userId: string;
  scope: "ALL" | "SHARED";
  linkId?: string | undefined;
  documentId?: string | undefined;
}

async function verifyViewAccess(params: ViewVerificationOptions): Promise<{
  id: string;
  documentId: string | null;
  dataRoomId: string | null;
  isDownloadOnly: boolean;
  viewedAt: Date;
}> {
  const view = await db.query.View.findFirst({
    columns: {
      id: true,
      documentId: true,
      dataRoomId: true,
      isDownloadOnly: true,
      viewedAt: true,
    },
    where: {
      RAW: (t) => {
        const conditions = [
          eq(t.id, params.viewId),
          eq(t.organizationId, params.organizationId),
          eq(t.isArchived, false),
        ];
        if (params.linkId) {
          conditions.push(eq(t.linkId, params.linkId));
        }
        if (params.documentId) {
          conditions.push(eq(t.documentId, params.documentId));
        }
        return andAll(...conditions);
      },
    },
  });

  if (!view) {
    throw new ApiError({
      code: "not_found",
      message: "View not found",
    });
  }

  if (view.dataRoomId) {
    const visible = await roomVisibleToActor(view.dataRoomId, {
      userId: params.userId,
      scope: params.scope,
    });
    if (!visible) {
      throw new ApiError({
        code: "not_found",
        message: "View not found",
      });
    }
  } else if (view.documentId) {
    await assertDocumentAccess(params.organizationId, view.documentId, {
      userId: params.userId,
      scope: params.scope,
    });
  }

  return view;
}

function parseTimeRangeParams(request: NextRequest): {
  since?: string | undefined;
  until?: string | undefined;
  timezone?: string | undefined;
} {
  const searchParams = request.nextUrl.searchParams;
  const timezoneParam = searchParams.get("timezone");
  const resolved = tzFromQuery(timezoneParam);
  if ("error" in resolved) {
    throw new ApiError({
      code: "bad_request",
      message: resolved.error,
    });
  }
  const timeZone = resolved.timeZone;
  const { startDate, endDate } = parseAnalyticsDateRange(
    searchParams,
    timeZone,
    {
      start: "since",
      end: "until",
    },
  );
  const since = startDate ? formatDateForTinybird(startDate) : undefined;
  const until = endDate ? formatDateForTinybird(endDate) : undefined;

  return { since, until, timezone: timeZone };
}

export async function handleViewApiRoute<T>(
  request: NextRequest,
  context: Pick<OrganizationContext, "organizationId" | "userId" | "role">,
  params: {
    viewId: string;
    linkId?: string | undefined;
    documentId?: string | undefined;
  },
  handler: (args: {
    view: {
      id: string;
      documentId: string | null;
      dataRoomId: string | null;
      isDownloadOnly: boolean;
      viewedAt: Date;
    };
    since?: string | undefined;
    until?: string | undefined;
    timezone?: string | undefined;
  }) => Promise<T>,
): Promise<NextResponse> {
  const view = await verifyViewAccess({
    viewId: params.viewId,
    organizationId: context.organizationId,
    userId: context.userId,
    scope: contentScopeForRole(context.role),
    linkId: params.linkId,
    documentId: params.documentId,
  });

  const { since, until, timezone } = parseTimeRangeParams(request);

  // A closed view's metrics are final (reusable); only download-only views
  // close by age: a long read view keeps accumulating events, and a frozen
  // ETag would pin stale metrics.
  const isClosed =
    view.isDownloadOnly &&
    Date.now() - view.viewedAt.getTime() >= VIEW_CLOSED_AFTER_MS;
  // The validator identifies the exact answer, not just the view: the same
  // view asked for a different range is a different representation.
  const etag = isClosed
    ? contentEtag(view.id, view.viewedAt, since, until, timezone)
    : null;
  const maxAgeSeconds = isClosed ? CLOSED_VIEW_MAX_AGE_SECONDS : 0;

  if (etag && isUnchanged(request, etag)) {
    return notModifiedResponse({ etag, maxAgeSeconds });
  }

  try {
    const result = await handler({ view, since, until, timezone });
    return NextResponse.json(
      { data: result },
      { headers: clientCacheHeaders({ etag, maxAgeSeconds }) },
    );
  } catch (error) {
    // Preserve structured errors (4xx codes) instead of masking
    // them into a generic 500; only wrap unexpected failures.
    if (error instanceof ApiError) {
      throw error;
    }
    console.error("Failed to process view API request:", error);
    throw new ApiError({
      code: "internal_server_error",
      message: "Failed to process request",
    });
  }
}
