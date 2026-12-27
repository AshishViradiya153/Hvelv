/* @license Enterprise */

"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { STORAGE_ACTIONS } from "@/features/analytics";
import type { StorageLogRow } from "@/features/analytics/server";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";

const EMPTY_LOGS: StorageLogRow[] = [];

type Pagination = {
  page: number;
  pageSize: number;
  hasMore: boolean;
};

type Logs = {
  logs: StorageLogRow[];
  pagination: Pagination;
};

const storageLogRowSchema = z.looseObject({
  id: z.string(),
  timestamp: z.string(),
  action: z.enum(STORAGE_ACTIONS),
  actorName: z.string(),
  bucket: z.string().nullable(),
  region: z.string().nullable(),
  keyPrefix: z.string().nullable(),
  accessKeyIdLast4: z.string().nullable(),
});

const logsSchema = z.looseObject({
  logs: z.array(storageLogRowSchema),
  pagination: z.looseObject({
    page: z.number(),
    pageSize: z.number(),
    hasMore: z.boolean(),
  }),
});

export default function useStorageLogs({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  page = 1,
  pageSize = 10,
}: {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const searchParams = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });

  const key = orgDataKey(
    organizationSlug || organizationId
      ? `/api/internal/storage/audit-logs?${searchParams.toString()}`
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, error, refetch } = useQuery({
    ...apiQueryOptions<Logs>(
      key,
      "hooks/query/storage/useStorageLogs:key",
      (url, init) => fetcherSchema(url, logsSchema, init),
    ),
    placeholderData: keepPreviousData(key),
  });

  return {
    logs: data?.logs ?? EMPTY_LOGS,
    pagination: data?.pagination,
    isPending: queryPending(key, data, error),
    error,
    refetch,
  };
}
