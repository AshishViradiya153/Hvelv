"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { useSeedReady } from "@/components/providers/SeedReadyContext";
import type { Room } from "@/features/content/server";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";
import { getApiRoomsUrl } from "@/lib/utils/routes/apiRoutes";

export type { Room } from "@/features/content/server";

/** Stable identity while pending: a fresh `[]` per render loops identity guards downstream. */
const EMPTY_ROOMS: Room[] = [];

const roomSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  documentCount: z.number(),
  folderCount: z.number(),
  tagIds: z.array(z.string()),
  isArchived: z.boolean(),
  enableQA: z.boolean(),
  roomOnlyUploads: z.boolean(),
  ownerId: z.string(),
  purposeType: z.string().nullable(),
  customPurpose: z.string().nullable(),
});

const roomsEnvelopeSchema = z.object({
  data: z.array(roomSchema),
  total: z.number(),
  page: z.number().optional(),
  perPage: z.number().optional(),
});

type RoomsOptions = OrgScope & {
  enabled?: boolean | undefined;
  isArchived?: boolean | undefined;
};

export default function useRooms({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
  isArchived = false,
}: RoomsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const seedReady = useSeedReady();
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && seedReady;

  const key = orgDataKey(
    queryEnabled
      ? getApiRoomsUrl(organizationSlug ?? "", { isArchived })
      : null,
    organizationSlug,
    organizationId,
  );

  const {
    data: datarooms,
    isFetching,
    error,
    refetch,
  } = useQuery({
    ...apiQueryOptions<Room[]>(key, "rooms:list", async (url, init) => {
      const envelope = await fetcherSchema(url, roomsEnvelopeSchema, init);
      return envelope.data;
    }),
    placeholderData: keepPreviousData<Room[]>(key),
  });

  return {
    datarooms: datarooms ?? EMPTY_ROOMS,
    isPending: queryPending(key, datarooms, error),
    isFetching,
    error,
    refetch,
  };
}
