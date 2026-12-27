"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { AuditLogFilterOption } from "@/features/analytics/server/queries/audit-logs/auditLogOptions";
import { buildAnalyticsParams } from "@/features/analytics/shared/viewers/queryParams.ts";
import { VERIFIED_VALUE } from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { AUDIT_LOG_VERIFIED } from "@/lib/constants/tableQueryKeys";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, useOptionSearch } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";

const EMPTY_OPTIONS: AuditLogFilterOption[] = [];

const auditFilterOptionsSchema = z.object({
  options: z.array(z.object({ value: z.string(), label: z.string() })),
});

const auditFilterOptionsResponseSchema = z
  .object({ data: auditFilterOptionsSchema })
  .transform((v) => v.data);

export interface AuditFilterOptionsParams {
  organizationSlug: string;
  dataroomId: string;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  groupId?: string | undefined;
  verifiedOnly?: boolean | undefined;
  includeValues?: string[] | undefined;
  enabled?: boolean | undefined;
}

/** Shared server-searched filter options for the audit log endpoints. */
export function useAuditFilterOptions(
  segment: "actors" | "targets",
  {
    organizationSlug,
    dataroomId,
    startDate,
    endDate,
    groupId,
    verifiedOnly = false,
    includeValues,
    enabled = true,
  }: AuditFilterOptionsParams,
) {
  const { organizationId } = useOrgQueryIdentity({ organizationSlug });
  const timeZone = useResolvedTimezone();
  const { setSearch, debouncedSearch } = useOptionSearch();

  const key = useMemo(() => {
    if (!enabled || !dataroomId) return null;
    const query = new URLSearchParams(
      buildAnalyticsParams({
        timeZone,
        startDate,
        endDate,
        extra: {
          ...(groupId ? { groupId } : {}),
          ...(debouncedSearch ? { search: debouncedSearch } : {}),
          ...(includeValues?.length
            ? { include: JSON.stringify(includeValues) }
            : {}),
          ...(verifiedOnly ? { [AUDIT_LOG_VERIFIED]: VERIFIED_VALUE } : {}),
        },
      }),
    ).toString();
    return orgDataKey(
      `/api/internal/datarooms/${dataroomId}/audit-logs/${segment}?${query}`,
      organizationSlug,
      organizationId,
    );
  }, [
    enabled,
    dataroomId,
    organizationSlug,
    organizationId,
    timeZone,
    startDate,
    endDate,
    groupId,
    verifiedOnly,
    includeValues,
    debouncedSearch,
    segment,
  ]);

  const { data } = useQuery({
    ...apiQueryOptions<{ options: AuditLogFilterOption[] }>(
      key,
      `hooks/query/analytics/useAuditFilterOptions:${segment}:key`,
      (url, init) => fetcherSchema(url, auditFilterOptionsResponseSchema, init),
    ),
    placeholderData: keepPreviousData(key),
  });
  return { options: data?.options ?? EMPTY_OPTIONS, setSearch };
}
