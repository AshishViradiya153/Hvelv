"use client";

import { z } from "zod";

import { useDocumentAnalyticsQuery } from "@/features/analytics/hooks/query/useDocumentAnalyticsQuery";
import {
  viewerOptionSchema,
  type ViewerOption,
} from "@/features/analytics/shared/viewers/viewerFilterParams.ts";
import { useOptionSearch } from "@/lib/query/options";
import type { OrgScope } from "@/lib/query/orgScope";

const EMPTY_VIEWER_OPTIONS: ViewerOption[] = [];

type ViewerOptionsInput = OrgScope & {
  documentId: string;
  since?: number | undefined;
  until?: number | undefined;
  excludeInternal?: boolean | undefined;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  /** Current filter values, kept in the answer even outside the search cap. */
  selectedEmails?: string[] | undefined;
  enabled?: boolean | undefined;
};

type ViewerOptions = { viewers: ViewerOption[] };

const viewerOptionsSchema = z.object({
  viewers: z.array(viewerOptionSchema),
});

const viewerOptionsResponseSchema = z
  .object({ data: viewerOptionsSchema })
  .transform((v) => v.data);

export default function useViewerOptions(options: ViewerOptionsInput) {
  const { search, setSearch, debouncedSearch } = useOptionSearch();
  const { data, error, isPending } = useDocumentAnalyticsQuery<ViewerOptions>(
    {
      organizationSlug: options.organizationSlug,
      organizationId: options.organizationId,
      documentId: options.documentId,
      since: options.since,
      until: options.until,
      excludeInternal: options.excludeInternal,
      dataroomId: options.dataroomId,
      groupId: options.groupId,
      viewerEmails: options.selectedEmails,
      enabled: options.enabled,
    },
    {
      queryKeyTag: "hooks/query/analytics/useViewerOptions:key",
      path: "analytics/viewers",
      extraParams: { search: debouncedSearch || undefined },
      schema: viewerOptionsResponseSchema,
    },
  );

  return {
    viewers: data?.viewers ?? EMPTY_VIEWER_OPTIONS,
    search,
    setSearch,
    error,
    isPending,
  };
}
