"use client";

import { useCallback, useEffect, useMemo } from "react";
import { parseAsString, useQueryState } from "nuqs";

import { NUQS_OPTIONS } from "@hvelv/shared/lib/nuqs";

import { useDocumentVisitRooms, type VisitRoom } from "@/features/documents";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import type { SingleSelectFilter } from "@/lib/filters/singleSelectFilter";
import type { OrgScope } from "@/lib/query/orgScope";

export type AnalyticsDataroomFilter = SingleSelectFilter<VisitRoom> & {
  selectedRoom: VisitRoom | undefined;
  /** Usable before options load; the server re-validates room scope. */
  scopeDataroomId: string | undefined;
};

export function useAnalyticsDataroomFilter({
  organizationSlug,
  organizationId,
  documentId,
  dataroomId,
  paramKey = QUERY_KEYS.documentAnalytics.roomId,
}: OrgScope & {
  documentId: string;
  dataroomId?: string | undefined;
  paramKey?: string | undefined;
}): AnalyticsDataroomFilter {
  const { data, isLoading, isError } = useDocumentVisitRooms({
    organizationSlug,
    organizationId,
    documentId,
    enabled: !dataroomId,
  });
  const rooms = useMemo(() => data?.rooms ?? [], [data]);
  const [roomParam, setRoomParam] = useQueryState(
    paramKey,
    parseAsString.withOptions(NUQS_OPTIONS),
  );
  const selectedRoom = useMemo(
    () => rooms.find((room) => room.id === roomParam),
    [rooms, roomParam],
  );

  const set = useCallback(
    (next: string | null) => {
      void setRoomParam(next);
    },
    [setRoomParam],
  );

  useEffect(() => {
    if (roomParam && !selectedRoom && !isLoading && !isError) set(null);
  }, [roomParam, selectedRoom, isLoading, isError, set]);

  return useMemo(
    () => ({
      enabled: !dataroomId && rooms.length > 0,
      options: rooms,
      selectedId: selectedRoom?.id,
      selectedRoom,
      scopeDataroomId: dataroomId ?? roomParam ?? undefined,
      set,
    }),
    [dataroomId, roomParam, rooms, selectedRoom, set],
  );
}
