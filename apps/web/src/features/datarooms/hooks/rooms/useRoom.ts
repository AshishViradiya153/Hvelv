"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { DataroomWire } from "@/features/datarooms/server/preview/serializeDataroom";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

const dataroomWireSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  organizationId: z.string(),
  isArchived: z.boolean(),
  enableQA: z.boolean(),
  roomOnlyUploads: z.boolean(),
  purposeType: z.string().nullable(),
  customPurpose: z.string().nullable(),
  tags: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const dataroomWireResponseSchema = z
  .object({ data: dataroomWireSchema })
  .transform((v) => v.data);

type RoomOptions = OrgScope & {
  dataroomId: string;
  enabled?: boolean | undefined;
};

export default function useRoom({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  dataroomId,
  enabled = true,
}: RoomOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && dataroomId;

  const key = orgDataKey(
    queryEnabled ? `/api/v1/datarooms/${dataroomId}/detail` : null,
    organizationSlug,
    organizationId,
  );

  const {
    data: dataroom,
    isFetching,
    isPending,
    error,
    refetch,
  } = useQuery({
    ...apiQueryOptions<DataroomWire>(
      key,
      "hooks/query/content/useRoom:key",
      (url, init) => fetcherSchema(url, dataroomWireResponseSchema, init),
    ),
  });

  return {
    dataroom,
    isPending: Boolean(key) && isPending,
    isFetching,
    error,
    refetch,
  };
}
