import { z } from "zod";

import { useVisitCacheQuery } from "@/features/analytics/hooks/query/overview/useVisitCacheQuery";
import type { PageDuration } from "@/features/analytics/shared/utils/analytics.ts";
import type { OrgScope } from "@/lib/query/orgScope";

type PageDurationOptions = OrgScope & {
  documentId?: string | null | undefined;
  linkId?: string | null | undefined;
  viewId: string;
  since?: number | undefined;
  until?: number | undefined;
  viewedAt?: Date | string | null | undefined;
  enabled?: boolean | undefined;
};

const QUERY_KEY_TAG = "hooks/query/analytics/usePageDuration:key";

const pageDurationSchema = z.object({
  pageNumber: z.string(),
  sumDuration: z.number(),
  versionNumber: z.number().optional(),
});

export default function usePageDuration({
  organizationSlug,
  organizationId,
  documentId,
  linkId,
  viewId,
  since,
  until,
  viewedAt,
  enabled = true,
}: PageDurationOptions) {
  const idKey = documentId ? "documentId" : "linkId";
  const id = documentId ?? linkId ?? "";

  const { data, isPending, error } = useVisitCacheQuery<PageDuration>({
    organizationSlug,
    organizationId,
    viewId,
    endpoint: "page-duration",
    extraParams: { [idKey]: id, since, until },
    viewedAt,
    enabled: enabled && !!id,
    queryKeyTag: QUERY_KEY_TAG,
    schema: pageDurationSchema,
  });
  return { pageDuration: data, isPending, error };
}
