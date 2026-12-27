"use client";

import { z } from "zod";

import {
  useDocumentAnalyticsQuery,
  type DocumentAnalyticsQueryOptions,
} from "@/features/analytics/hooks/query/useDocumentAnalyticsQuery";
import {
  downloadsOverTimeSchema,
  type DownloadsOverTime,
} from "@/features/analytics/shared/insights/downloadsOverTime";
import type { ViewsOverTimeGranularity } from "@/features/analytics/shared/insights/viewsOverTime";

const downloadsOverTimeResponseSchema = z
  .object({ data: downloadsOverTimeSchema })
  .transform((v) => v.data);

type Options = DocumentAnalyticsQueryOptions & {
  versionNumber: number;
  linkId?: string | undefined;
  granularity: ViewsOverTimeGranularity;
};

export default function useDownloadsOverTime(options: Options) {
  const { data, isPending, isFetching, error } =
    useDocumentAnalyticsQuery<DownloadsOverTime>(options, {
      queryKeyTag: "hooks/query/analytics/useDownloadsOverTime:key",
      path: "version/{version}/downloads-over-time",
      extraParams: {
        granularity: options.granularity,
        linkId: options.linkId,
      },
      schema: downloadsOverTimeResponseSchema,
    });

  return {
    series: data,
    isPending,
    isFetching,
    error,
  };
}
