"use client";

import { useQuery } from "@tanstack/react-query";

import { getRoomQaAttachOptions } from "@/lib/actions/room-qa";

import type { QaDocumentOption } from "../dialogs/AddQuestionDialog";

/** Lazily loads room items for the Add-Q&A context picker (dialog open). */
export function useQaAttachOptions(
  dataRoomId: string,
  organizationId: string,
  enabled: boolean,
): QaDocumentOption[] | undefined {
  const { data } = useQuery({
    queryKey: ["qa-attach-options", organizationId, dataRoomId],
    queryFn: async () => {
      const result = await getRoomQaAttachOptions({
        dataRoomId,
        organizationId,
      });
      return result.success ? result.data.options : [];
    },
    enabled: enabled && Boolean(dataRoomId),
    staleTime: 60_000,
  });
  return data;
}
