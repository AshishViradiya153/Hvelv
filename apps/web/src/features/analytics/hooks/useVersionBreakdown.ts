"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { z } from "zod";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { fillKnownCategories } from "@/features/analytics/components/DeviceBreakdown/fillKnownCategories";
import {
  useDocumentAnalyticsQuery,
  type DocumentAnalyticsQueryOptions,
} from "@/features/analytics/hooks/query/useDocumentAnalyticsQuery";
import { deviceBreakdownSchema } from "@/features/analytics/schemas/deviceBreakdown";
import {
  EMPTY_VERSION_BREAKDOWN,
  type VersionBreakdown,
} from "@/features/analytics/schemas/versionBreakdown";

const deviceBreakdownResponseSchema = z
  .object({ data: deviceBreakdownSchema })
  .transform((v) => v.data);

export type VersionBreakdownScope = DocumentAnalyticsQueryOptions;

export function useVersionBreakdown(options: VersionBreakdownScope) {
  const { data, isPending, isFetching, error } =
    useDocumentAnalyticsQuery<VersionBreakdown>(options, {
      queryKeyTag: "hooks/query/analytics/useVersionBreakdown:key",
      path: "version/{version}/breakdown",
      schema: deviceBreakdownResponseSchema,
    });

  const { i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const source = data ?? EMPTY_VERSION_BREAKDOWN;
  const devices = fillKnownCategories(
    {
      total: source.total,
      devices: source.devices,
      operatingSystems: source.operatingSystems,
      browsers: source.browsers,
    },
    tr,
  );

  return {
    breakdown: { ...source, ...devices },
    isPending,
    isFetching,
    error,
  };
}
