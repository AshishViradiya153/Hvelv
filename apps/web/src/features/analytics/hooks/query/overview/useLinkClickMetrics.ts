"use client";

import { z } from "zod";

import { useCachedAnalytics } from "@/features/analytics/hooks/query/overview/useCachedAnalytics";
import {
  useDocumentAnalyticsRequest,
  type DocumentAnalyticsQueryOptions,
} from "@/features/analytics/hooks/query/useDocumentAnalyticsQuery";
import {
  linkClickMetricsSchema,
  type LinkClickMetrics,
} from "@/features/analytics/shared/utils/analytics.ts";
import { EMPTY_LINK_CLICK_METRICS } from "@/features/analytics/shared/utils/linkClickMetrics.ts";

const linkClickMetricsResponseSchema = z
  .object({ data: linkClickMetricsSchema })
  .transform((v) => v.data);

type LinkClickMetricsOptions = DocumentAnalyticsQueryOptions & {
  linkId?: string | null | undefined;
};

export default function useLinkClickMetrics(options: LinkClickMetricsOptions) {
  const { url, enabled, scope } = useDocumentAnalyticsRequest(options, {
    queryKeyTag: "hooks/query/analytics/useLinkClickMetrics:key",
    path: "link-clicks",
    extraParams: { linkId: options.linkId ?? undefined },
  });

  const { data, isPending, error } = useCachedAnalytics<LinkClickMetrics>({
    queryKeyTag: "hooks/query/analytics/useLinkClickMetrics:key",
    url,
    family: "document-analytics",
    scope,
    enabled,
    schema: linkClickMetricsResponseSchema,
  });

  return {
    metrics: data ?? EMPTY_LINK_CLICK_METRICS,
    isPending,
    error,
  };
}
