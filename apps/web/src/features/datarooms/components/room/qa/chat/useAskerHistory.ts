"use client";

import { useMemo } from "react";
import { skipToken, useQuery } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { RoomQuestion, RoomQuestions } from "@/features/content/server";
import {
  reviveQuestionDates,
  roomQuestionsSchema,
  type WireRoomQuestions,
} from "@/features/datarooms/hooks/qa/useRoomQuestions";
import { fetcherSchema } from "@/lib/fetcher";
import { disabledQueryKey } from "@/lib/query/options";
import { keepPreviousData } from "@/lib/query/placeholder";

import { buildAskerHistoryUrl } from "./groups";

const EMPTY_QUESTIONS: RoomQuestions["questions"] = [];

interface AskerHistoryOptions {
  selectedQuestion: RoomQuestion | null;
  dataRoomId: string;
  organizationSlug: string;
}

export function useAskerHistory({
  selectedQuestion,
  dataRoomId,
  organizationSlug,
}: AskerHistoryOptions) {
  const selectedAsker = useMemo(() => {
    if (!selectedQuestion) return null;
    if (selectedQuestion.viewer?.id) {
      return {
        askedViewerId: selectedQuestion.viewer.id,
        askedUserId: undefined,
      };
    }
    if (selectedQuestion.user?.id) {
      return {
        askedViewerId: undefined,
        askedUserId: selectedQuestion.user.id,
      };
    }
    return null;
  }, [selectedQuestion]);

  const askerHistoryUrl = useMemo(
    () =>
      orgDataKey(
        selectedAsker
          ? buildAskerHistoryUrl({
              organizationSlug,
              dataRoomId,
              askedViewerId: selectedAsker.askedViewerId,
              askedUserId: selectedAsker.askedUserId,
              perPage: 200,
            })
          : null,
        organizationSlug,
      ),
    [dataRoomId, organizationSlug, selectedAsker],
  );

  const { data: askerHistoryData } = useQuery<
    WireRoomQuestions,
    Error,
    RoomQuestions
  >({
    queryKey: askerHistoryUrl
      ? [askerHistoryUrl]
      : disabledQueryKey(
          "app/(dashboard)/organization/[slug]/datarooms/[id]/qa/_components/QAChatView:askerHistoryUrl",
        ),
    queryFn: askerHistoryUrl
      ? ({ signal }) =>
          fetcherSchema(askerHistoryUrl, roomQuestionsSchema, { signal })
      : skipToken,
    select: reviveQuestionDates,
    placeholderData: keepPreviousData<WireRoomQuestions>(askerHistoryUrl),
  });

  return {
    askerHistory: askerHistoryData?.questions ?? EMPTY_QUESTIONS,
    total: askerHistoryData?.total ?? null,
  };
}
