"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { withCursor } from "@/lib/query/cursor";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";

export type WebhookSummary = {
  id: string;
  targetUrl: string;
  description: string | null;
  operations: string[];
  hasSecret: boolean;
  consecutiveFailures: number;
  disabledAt: string | null;
  disabledReason?: string | null;
  apiVersion?: string;
  customHeaderNames: string[];
  createdAt: string;
  updatedAt: string;
};

type Webhooks = { data: WebhookSummary[] };

export const webhookSummarySchema = z.object({
  id: z.string(),
  targetUrl: z.string(),
  description: z.string().nullable(),
  operations: z.array(z.string()),
  hasSecret: z.boolean(),
  consecutiveFailures: z.number(),
  disabledAt: z.string().nullable(),
  disabledReason: z.exactOptional(z.string().nullable()),
  apiVersion: z.exactOptional(z.string()),
  customHeaderNames: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const webhooksPageSchema = z.object({
  data: z.array(webhookSummarySchema),
  pagination: z.object({
    nextCursor: z.string().nullable(),
  }),
});

const EMPTY_WEBHOOKS: WebhookSummary[] = [];

/** Walk every cursor page (100 per page, up to 500 endpoints per org);
 * a cursor cycle or an empty page ends the walk. */
async function fetchAllWebhooks(
  url: string,
  init?: RequestInit,
): Promise<Webhooks> {
  const first = await fetcherSchema(url, webhooksPageSchema, init);
  const webhooks = [...first.data];
  const seen = new Set<string>();
  let cursor = first.pagination.nextCursor;
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    const next = await fetcherSchema(
      withCursor(url, cursor),
      webhooksPageSchema,
      init,
    );
    if (next.data.length === 0) break;
    webhooks.push(...next.data);
    cursor = next.pagination.nextCursor;
  }
  return { data: webhooks };
}

export default function useWebhooks({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
}: {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  enabled?: boolean | undefined;
}) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);
  const key = orgDataKey(
    queryEnabled ? `/api/v1/webhooks?limit=100` : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<Webhooks>(
      key,
      "hooks/query/content/useWebhooks:key",
      (url, init) => fetchAllWebhooks(url, init),
    ),
    placeholderData: keepPreviousData(key),
  });

  return {
    webhooks: data?.data ?? EMPTY_WEBHOOKS,
    isPending: queryPending(key, data, error),
    isFetching,
    error,
    refetch,
  };
}
