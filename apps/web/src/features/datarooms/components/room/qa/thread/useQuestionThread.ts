"use client";

import * as React from "react";
import { skipToken, useQuery } from "@tanstack/react-query";
import { z } from "zod";

import {
  QUESTION_PRIORITY_VALUES,
  QUESTION_STATUS_VALUES,
} from "@hvelv/db/enums";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { RoomQuestionDetail } from "@/features/content/server";
import { fetcherSchema } from "@/lib/fetcher";
import { disabledQueryKey } from "@/lib/query/options";
import { getApiRoomQuestionsUrl } from "@/lib/utils/routes/apiRoutes";

const roomQuestionDetailSchema = z.object({
  id: z.string(),
  question: z.string(),
  status: z.enum(QUESTION_STATUS_VALUES),
  priority: z.enum(QUESTION_PRIORITY_VALUES),
  isPublished: z.boolean(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  answeredAt: z.coerce.date().nullable(),
  closedAt: z.coerce.date().nullable(),
  viewer: z.object({ id: z.string(), email: z.string() }).nullable(),
  user: z
    .object({ id: z.string(), name: z.string().nullable(), email: z.string() })
    .nullable(),
  assignedTo: z
    .object({ id: z.string(), name: z.string().nullable(), email: z.string() })
    .nullable(),
  document: z.object({ id: z.string(), name: z.string() }).nullable(),
  folder: z.object({ id: z.string(), name: z.string() }).nullable(),
  answers: z.array(
    z.object({
      id: z.string(),
      answer: z.string(),
      status: z.string(),
      createdAt: z.coerce.date(),
      publishedAt: z.coerce.date().nullable(),
      user: z
        .object({
          id: z.string(),
          name: z.string().nullable(),
          email: z.string(),
        })
        .nullable(),
    }),
  ),
});

const roomQuestionDetailResponseSchema = z
  .object({ data: roomQuestionDetailSchema })
  .transform((v) => v.data);

interface QuestionThreadOptions {
  questionId: string;
  dataRoomId: string;
  organizationSlug: string;
  variant: "dialog" | "embedded";
  isOpen: boolean;
  onReset: () => void;
}

export function useQuestionThread({
  questionId,
  dataRoomId,
  organizationSlug,
  variant,
  isOpen,
  onReset,
}: QuestionThreadOptions) {
  const queryEnabled =
    Boolean(questionId) && (variant === "embedded" || isOpen);

  const questionKey = orgDataKey(
    queryEnabled
      ? getApiRoomQuestionsUrl(organizationSlug, dataRoomId, questionId)
      : null,
    organizationSlug,
  );

  const thread = useQuery<RoomQuestionDetail>({
    queryKey: questionKey
      ? [questionKey]
      : disabledQueryKey(
          "app/(dashboard)/organization/[slug]/datarooms/[id]/qa/_components/QuestionThreadDialog:questionKey",
        ),
    queryFn: questionKey
      ? ({ signal }) =>
          fetcherSchema(questionKey, roomQuestionDetailResponseSchema, {
            signal,
          })
      : skipToken,
  });

  const publishedAnswers = React.useMemo(
    () => thread.data?.answers.filter((a) => a.status === "PUBLISHED") || [],
    [thread.data],
  );

  const draftAnswers = React.useMemo(
    () => thread.data?.answers.filter((a) => a.status === "DRAFT") || [],
    [thread.data],
  );

  const mostRecentDraft =
    draftAnswers.length > 0 ? (draftAnswers.at(-1) ?? null) : null;

  const prevOpenRef = React.useRef(isOpen);
  React.useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = isOpen;
    if (wasOpen && !isOpen) onReset();
  }, [isOpen, onReset]);

  const prevQuestionIdRef = React.useRef(questionId);
  React.useEffect(() => {
    const prevId = prevQuestionIdRef.current;
    prevQuestionIdRef.current = questionId;
    if (variant === "embedded" && prevId !== questionId) onReset();
  }, [questionId, variant, onReset]);

  return {
    question: thread.data,
    isLoading: thread.isLoading,
    error: thread.error,
    refetch: thread.refetch,
    publishedAnswers,
    draftAnswers,
    mostRecentDraft,
  };
}
