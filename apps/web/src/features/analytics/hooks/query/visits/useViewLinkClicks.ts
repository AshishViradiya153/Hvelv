import { z } from "zod";

import { useVisitCacheQuery } from "@/features/analytics/hooks/query/overview/useVisitCacheQuery";
import type { OrgScope } from "@/lib/query/orgScope";

type ViewLinkClicksOptions = OrgScope & {
  viewId: string;
  linkId?: string | undefined;
  documentId?: string | undefined;
  versionNumber?: number | null | undefined;
  viewedAt?: Date | string | null | undefined;
  enabled?: boolean | undefined;
};

export interface LinkClick {
  id: string;
  timestamp: string;
  pageNumber?: string | undefined;
  versionNumber?: number | undefined;
  href: string;
  redirectUrl: string;
}

const linkClickSchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  pageNumber: z.string().optional(),
  versionNumber: z.number().optional(),
  href: z.string(),
  redirectUrl: z.string(),
});

export default function useViewLinkClicks({
  organizationSlug,
  organizationId,
  viewId,
  linkId,
  documentId,
  versionNumber,
  viewedAt,
  enabled = true,
}: ViewLinkClicksOptions) {
  const { data, isPending, error } = useVisitCacheQuery<LinkClick>({
    organizationSlug,
    organizationId,
    viewId,
    endpoint: "link-clicks",
    extraParams: { linkId, documentId, versionNumber },
    viewedAt,
    enabled: enabled && (!!linkId || !!documentId),
    queryKeyTag: "hooks/query/analytics/useViewLinkClicks:key",
    schema: linkClickSchema,
  });
  return { linkClicks: data, isPending, error };
}
