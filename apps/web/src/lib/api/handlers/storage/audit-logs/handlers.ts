/* @license Enterprise */

import { boundedPage } from "@hvelv/shared/api/pagination";

import { getStorageLogs } from "@/features/analytics/server/queries/audit-logs/getStorageLogs";
import type { ApiKeyContext } from "@/features/auth/server/api-key/types";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { pageParamsFromSearch } from "@hvelv/shared/lib/listParams";

import type { RouteParams } from "@/lib/api/routeParams";

interface StorageLogsArgs {
  organizationId: string;
}

async function listStorageLogsCore(
  request: NextRequest,
  context: StorageLogsArgs,
) {
  const searchParams = request.nextUrl.searchParams;
  const { page: requestedPage, perPage } = pageParamsFromSearch(searchParams, {
    perPageKey: "pageSize",
    defaultPerPage: 10,
    maxPerPage: 50,
  });
  const { page, perPage: pageSize } = boundedPage(requestedPage, perPage, {
    maxPerPage: 50,
  });

  const { logs, hasMore } = await getStorageLogs({
    organizationId: context.organizationId,
    page,
    pageSize,
  });

  if (process.env.NODE_ENV !== "production") {
    console.warn(
      `[storage-logs] org=${context.organizationId} page=${page} logs=${logs.length}`,
    );
  }

  return {
    logs,
    pagination: { page, pageSize, hasMore },
  };
}

export async function listStorageLogsV1(
  request: NextRequest,
  context: ApiKeyContext,
  _params: RouteParams,
) {
  const payload = await listStorageLogsCore(request, {
    organizationId: context.organizationId,
  });
  return context.transport === "session"
    ? NextResponse.json(payload)
    : NextResponse.json({ data: payload });
}
