import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { buildPermsApiParams } from "@/features/sharing/shared/permissions/permsParams.ts";
import {
  permsMatrixSchema,
  type PermsMatrix,
} from "@/features/sharing/shared/permissions/permsTypes";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

const permsMatrixResponseSchema = z
  .object({ data: permsMatrixSchema })
  .transform((v) => v.data);

type PermsOptions = OrgScope & {
  documentId: string;
  dataroomId?: string | null | undefined;
  linksPage?: number | undefined;
  linksPerPage?: number | undefined;
  groupsPage?: number | undefined;
  groupsPerPage?: number | undefined;
  enabled?: boolean | undefined;
};

export default function usePerms({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  documentId,
  dataroomId,
  linksPage = 1,
  linksPerPage = 10,
  groupsPage = 1,
  groupsPerPage = 10,
  enabled = true,
}: PermsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const key = orgDataKey(
    enabled && Boolean(organizationSlug || organizationId) && documentId
      ? `/api/v1/documents/${documentId}/permissions?${buildPermsApiParams({
          dataroomId,
          linksPage,
          linksPerPage,
          groupsPage,
          groupsPerPage,
        })}`
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, isPending, error, refetch } = useQuery({
    ...apiQueryOptions<PermsMatrix>(
      key,
      "hooks/query/usePerms:key",
      (url, init) => fetcherSchema(url, permsMatrixResponseSchema, init),
    ),
  });

  return {
    matrix: data,
    isPending: Boolean(key) && isPending,
    isFetching,
    error,
    refetch,
  };
}
