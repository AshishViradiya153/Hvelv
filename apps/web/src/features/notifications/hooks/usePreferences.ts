"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import type { NotificationCategory, NotificationKind } from "@hvelv/db/enums";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { defaultEmailForKind } from "@/features/notifications/emailKinds";
import { notificationKindSchema } from "@/features/notifications/schemas/values";
import { NOTIFICATION_CATEGORIES } from "@/features/notifications/shared/kinds";
import { fetcherSchema } from "@/lib/fetcher";
import { notificationsPreferencesUrl } from "@/lib/query/keys";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

export interface Preference {
  kind: NotificationKind;
  category: NotificationCategory;
  inApp: boolean;
  email: boolean;
}

export interface Preferences {
  preferences: {
    kind: NotificationKind;
    inApp: boolean;
    email: boolean;
  }[];
  kinds: readonly { kind: NotificationKind; category: NotificationCategory }[];
}

const preferencesSchema = z.looseObject({
  preferences: z.array(
    z.looseObject({
      kind: notificationKindSchema,
      inApp: z.boolean(),
      email: z.boolean(),
    }),
  ),
  kinds: z.array(
    z.looseObject({
      kind: notificationKindSchema,
      category: z.enum(NOTIFICATION_CATEGORIES),
    }),
  ),
});

const preferencesResponseSchema = z
  .looseObject({ data: preferencesSchema })
  .transform((v) => v.data);

type PreferencesOptions = {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  enabled?: boolean | undefined;
};

export function usePreferences({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
}: PreferencesOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);

  const key = useMemo(() => {
    if (!queryEnabled) return null;
    return orgDataKey(
      notificationsPreferencesUrl(),
      organizationSlug,
      organizationId,
    );
  }, [queryEnabled, organizationSlug, organizationId]);

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<Preferences>(
      key,
      "features/notifications/usePreferences:key",
      (url, init) => fetcherSchema(url, preferencesResponseSchema, init),
    ),
  });

  const items: Preference[] = useMemo(() => {
    const saved = new Map((data?.preferences ?? []).map((p) => [p.kind, p]));
    return (data?.kinds ?? []).map(({ kind, category }) => ({
      kind,
      category,
      inApp: saved.get(kind)?.inApp ?? true,
      email: saved.get(kind)?.email ?? defaultEmailForKind(kind),
    }));
  }, [data]);

  return {
    items,
    // False when disabled (skipToken): raw isPending would spin forever.
    isPending: queryPending(key, data, error),
    isFetching,
    error,
    refetch,
    queryKey: key,
  };
}
