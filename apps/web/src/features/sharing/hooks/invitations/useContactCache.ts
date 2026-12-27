"use client";

import { useCallback, useMemo } from "react";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { ViewerDetail } from "@/features/content/server";
import { isAccessError } from "@/lib/api/clientErrors";
import {
  dropCacheEntry,
  planCache,
  readCacheEntry,
} from "@/lib/indexeddb/cache";
import { loadForClientCache } from "@/lib/indexeddb/load";
import { fetchWithClientCache } from "@/lib/indexeddb/revalidate";
import { captureCacheStamp } from "@/lib/indexeddb/scope";
import { disabledQueryKey, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

type CachedViewer = {
  id: string;
  email: string;
  verified: boolean;
  invitedAt: string | null;
  isInternal: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  lastViewerName: string | null;
  lastActivity: string | null;
  totalViews: number;
};

const cachedViewerSchema = z.object({
  id: z.string(),
  email: z.string(),
  verified: z.boolean(),
  invitedAt: z.string().nullable(),
  isInternal: z.boolean(),
  isArchived: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastViewerName: z.string().nullable(),
  lastActivity: z.string().nullable(),
  totalViews: z.number(),
});

const cachedViewerResponseSchema = z
  .object({ data: cachedViewerSchema })
  .transform((v) => v.data);

function safeDate(value: string | null | undefined): Date | null {
  if (value == null || value === "") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function reviveViewer(raw: CachedViewer): ViewerDetail {
  return {
    ...raw,
    invitedAt: safeDate(raw.invitedAt),
    createdAt: safeDate(raw.createdAt) ?? new Date(0),
    updatedAt: safeDate(raw.updatedAt) ?? new Date(0),
    lastActivity: safeDate(raw.lastActivity),
  };
}

type ContactDetailOptions = OrgScope & {
  viewerId: string;
  enabled: boolean;
};

interface State {
  viewer: ViewerDetail | null;
  isPending: boolean;
  error: Error | null;
}

export function useContactCache({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  viewerId,
  enabled,
}: ContactDetailOptions): State & { refetch: () => Promise<void> } {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });

  const key = useMemo(
    () =>
      enabled && viewerId
        ? orgDataKey(
            `/api/v1/contacts/${viewerId}/viewer`,
            organizationSlug,
            organizationId,
          )
        : null,
    [enabled, viewerId, organizationSlug, organizationId],
  );

  const queryClient = useQueryClient();

  const {
    data,
    error,
    refetch: queryRefetch,
  } = useQuery<CachedViewer>({
    queryKey: key
      ? [key, organizationId ?? "", organizationSlug ?? ""]
      : disabledQueryKey("sharing/useContactCache:key"),
    queryFn: key
      ? async ({ signal }) => {
          const handle = planCache({
            url: key,
            scope: { organizationId, organizationSlug },
          });
          const rawEntry = await readCacheEntry<CachedViewer>(handle);
          // Cached entries predate schema validation on some paths; never
          // paint an entry whose shape no longer matches the wire schema.
          const entry =
            rawEntry && cachedViewerSchema.safeParse(rawEntry.data).success
              ? rawEntry
              : undefined;
          if (entry) {
            queryClient.setQueryData(
              [key, organizationId ?? "", organizationSlug ?? ""],
              entry.data,
              { updatedAt: entry.storedAt },
            );
          }
          return fetchWithClientCache<CachedViewer>({
            handle,
            family: "contact-detail",
            signal,
            entry,
            load: (init) =>
              loadForClientCache<CachedViewer>(
                key,
                init,
                cachedViewerResponseSchema,
              ),
          });
        }
      : skipToken,
  });

  const viewer = useMemo(() => {
    if (!data) return null;
    if (error && isAccessError(error)) return null;
    return reviveViewer(data);
  }, [data, error]);

  const refetch = useCallback(async (): Promise<void> => {
    if (!key) return;
    await dropCacheEntry(
      planCache({ url: key, scope: { organizationId, organizationSlug } }),
      captureCacheStamp(),
    );
    await queryRefetch();
  }, [key, organizationId, organizationSlug, queryRefetch]);

  return {
    viewer,
    isPending: queryPending(key, data, error),
    error,
    refetch,
  };
}
