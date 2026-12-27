import { skipToken, useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { useOrgSubscription } from "@/features/organization";
import { planCache } from "@/lib/indexeddb/cache";
import { loadForClientCache } from "@/lib/indexeddb/load";
import { fetchWithClientCache } from "@/lib/indexeddb/revalidate";
import { disabledQueryKey } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

type ViewUserAgentOptions = OrgScope & {
  viewId: string;
  linkId?: string | undefined;
  documentId?: string | undefined;
  viewedAt?: Date | string | null | undefined;
  enabled?: boolean | undefined;
};

const userAgentSchema = z.object({
  device: z.string(),
  browser: z.string(),
  os: z.string(),
  country: z.string().optional(),
  city: z.string().optional(),
});

const userAgentEnvelopeSchema = z.object({
  data: z.array(userAgentSchema),
});

export interface UserAgent {
  device: string;
  browser: string;
  os: string;
  country?: string | undefined;
  city?: string | undefined;
}

export default function useViewUserAgent({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  viewId,
  linkId,
  documentId,
  viewedAt: _viewedAt,
  enabled = true,
}: ViewUserAgentOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const active = enabled && Boolean(organizationSlug || organizationId);
  const { entitlements, isPending: subPending } = useOrgSubscription({
    organizationSlug,
    organizationId,
    enabled: active,
  });

  const dataReady = active && !subPending;
  const canFetch =
    dataReady &&
    entitlements?.viewerLocation === true &&
    !!viewId &&
    (!!linkId || !!documentId);

  const params = new URLSearchParams();
  if (linkId) {
    params.append("linkId", linkId);
  }
  if (documentId) {
    params.append("documentId", documentId);
  }

  const key = canFetch
    ? orgDataKey(
        `/api/v1/visits/${viewId}/user-agent?${params.toString()}`,
        organizationSlug,
        organizationId,
      )
    : null;

  const { data, error, isPending } = useQuery<{
    data: UserAgent[];
  }>({
    queryKey: key
      ? [key, organizationId ?? "", organizationSlug ?? ""]
      : disabledQueryKey("hooks/query/analytics/useViewUserAgent:key"),
    queryFn: key
      ? ({ signal }) => {
          const handle = planCache({
            url: key,
            scope: { organizationId, organizationSlug },
          });
          return fetchWithClientCache<{ data: UserAgent[] }>({
            handle,
            family: "visit-user-agent",
            signal,
            load: (init) =>
              loadForClientCache<{ data: UserAgent[] }>(
                key,
                init,
                userAgentEnvelopeSchema,
              ),
          });
        }
      : skipToken,
  });

  return {
    userAgent: canFetch ? (data?.data[0] ?? null) : null,
    isPending: active && (subPending || (canFetch && isPending)),
    error: canFetch ? error : undefined,
  };
}
