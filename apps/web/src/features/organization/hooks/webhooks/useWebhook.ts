/* @license Enterprise */

"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

import { webhookSummarySchema, type WebhookSummary } from "./useWebhooks";

type Webhook = { data: WebhookSummary };

const webhookSchema = z.object({ data: webhookSummarySchema });

export default function useWebhook({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  webhookId,
  enabled = true,
}: {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  webhookId: string;
  enabled?: boolean | undefined;
}) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && webhookId;
  const key = orgDataKey(
    queryEnabled ? `/api/v1/webhooks/${webhookId}` : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, isPending, error, refetch } = useQuery({
    ...apiQueryOptions<Webhook>(
      key,
      "hooks/query/content/useWebhook:key",
      (url, init) => fetcherSchema(url, webhookSchema, init),
    ),
  });

  return {
    webhook: data?.data ?? null,
    isPending: Boolean(key) && isPending,
    isFetching,
    error,
    refetch,
  };
}
