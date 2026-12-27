"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { notificationsUnreadUrl } from "@/lib/query/keys";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

const unreadSchema = z.looseObject({
  unread: z.number().int().nonnegative(),
  unseen: z.number().int().nonnegative().optional().default(0),
});

const unreadResponseSchema = z
  .looseObject({ data: unreadSchema })
  .transform((v) => v.data);

type UnreadOptions = {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  enabled?: boolean | undefined;
};

export function useUnread({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
}: UnreadOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);

  const key = useMemo(() => {
    if (!queryEnabled) return null;
    return orgDataKey(
      notificationsUnreadUrl(),
      organizationSlug,
      organizationId,
    );
  }, [queryEnabled, organizationSlug, organizationId]);

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<{ unread: number; unseen: number }>(
      key,
      "features/notifications/useUnread:key",
      (url, init) => fetcherSchema(url, unreadResponseSchema, init),
    ),
    refetchInterval: queryEnabled ? 60_000 : false,
    refetchIntervalInBackground: false,
  });

  return {
    unread: data?.unread ?? 0,
    unseen: data?.unseen ?? 0,
    isFetching,
    isPending: queryPending(key, data, error),
    error,
    refetch,
  };
}
