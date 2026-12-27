"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import type { SingleSelectFilterOption } from "@/lib/filters/singleSelectFilter";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

const SCOPE = "hooks/query/content/useDocumentVisitRooms:key";

export type VisitRoom = SingleSelectFilterOption;

const visitRoomsSchema = z.object({
  rooms: z.array(z.object({ id: z.string(), name: z.string() })),
});

const visitRoomsResponseSchema = z
  .object({ data: visitRoomsSchema })
  .transform((v) => v.data);

export default function useDocumentVisitRooms({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  documentId,
  enabled = true,
}: OrgScope & { documentId: string; enabled?: boolean | undefined }) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const key =
    enabled && documentId && (organizationSlug || organizationId)
      ? orgDataKey(
          `/api/v1/documents/${documentId}/visit-rooms`,
          organizationSlug,
          organizationId,
        )
      : null;
  return useQuery({
    ...apiQueryOptions<{ rooms: VisitRoom[] }>(key, SCOPE, (url, init) =>
      fetcherSchema(url, visitRoomsResponseSchema, init),
    ),
  });
}
