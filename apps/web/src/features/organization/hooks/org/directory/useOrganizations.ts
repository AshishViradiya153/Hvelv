"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { ORGS_QUERY_KEY } from "@hvelv/shared/lib/orgSlugResolution";

import { useSeedReady } from "@/components/providers/SeedReadyContext";
import { useSessionContext } from "@/features/auth";
import { useOrgChromeList } from "@/features/organization/hooks/org/switcher/useOrgChromeList";
import {
  clearOrgChrome,
  writeOrgChrome,
} from "@/features/organization/shared/identity/orgChrome.ts";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { keepPreviousData } from "@/lib/query/placeholder";
import { orgSummarySchema, type OrgSummary } from "@/lib/types/organization";

const EMPTY_ORGS: OrgSummary[] = [];

export default function useOrganizations() {
  const { isAuthenticated, user } = useSessionContext();
  const userId = user?.id;
  const chrome = useOrgChromeList(userId);
  const seedReady = useSeedReady();

  const key = isAuthenticated && seedReady ? ORGS_QUERY_KEY : null;

  const options = apiQueryOptions<OrgSummary[]>(
    key,
    "organizations:list",
    (url, init) => fetcherSchema(url, z.array(orgSummarySchema), init),
  );
  const { data, error, refetch } = useQuery({
    ...options,
    placeholderData: keepPreviousData(key),
  });

  useEffect(() => {
    if (!userId || data === undefined) return;
    if (data.length === 0) {
      clearOrgChrome(userId);
      return;
    }
    writeOrgChrome(userId, data);
  }, [data, userId]);

  return {
    organizations: data ?? chrome ?? EMPTY_ORGS,
    isPending: Boolean(key && data === undefined && !chrome && !error),
    error,
    refetch,
  };
}
