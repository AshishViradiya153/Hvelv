"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import {
  QUESTION_PRIORITY_VALUES,
  QUESTION_STATUS_VALUES,
} from "@hvelv/db/enums";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { RoomQuestionFilterParams } from "@/features/content";
import type { RoomQuestions } from "@/features/content/server";
import { fetcherSchema } from "@/lib/fetcher";
import { roomQuestionsUrl } from "@/lib/query/keys";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

export type { RoomQuestions } from "@/features/content/server";

const roomQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  status: z.enum(QUESTION_STATUS_VALUES),
  priority: z.enum(QUESTION_PRIORITY_VALUES),
  isPublished: z.boolean(),
  createdAt: z.iso.datetime(),
  viewer: z
    .object({
      id: z.string(),
      email: z.string(),
      verified: z.boolean().optional(),
    })
    .nullable(),
  user: z
    .object({ id: z.string(), name: z.string().nullable(), email: z.string() })
    .nullable(),
  assignedTo: z
    .object({ id: z.string(), name: z.string().nullable(), email: z.string() })
    .nullable(),
  _count: z.object({ answers: z.number() }),
  draftAnswer: z.object({ id: z.string(), answer: z.string() }).nullable(),
  publishedAnswer: z.object({ id: z.string(), answer: z.string() }).nullable(),
});

export const roomQuestionsSchema = z.object({
  questions: z.array(roomQuestionSchema),
  total: z.number(),
});

/** The v1 questions handler returns the list payload directly (no envelope). */
const roomQuestionsResponseSchema = roomQuestionsSchema;

export type WireRoomQuestions = z.infer<typeof roomQuestionsResponseSchema>;

/** Wire dates are ISO strings (fetched and seeded alike); revive for Date consumers. */
export function reviveQuestionDates(wire: WireRoomQuestions): RoomQuestions {
  return {
    ...wire,
    questions: wire.questions.map((question) => ({
      ...question,
      createdAt: new Date(question.createdAt),
    })),
  };
}

const EMPTY_QUESTIONS: RoomQuestions["questions"] = [];

type RoomQuestionsOptions = OrgScope &
  RoomQuestionFilterParams & {
    dataroomId?: string | undefined;
    enabled?: boolean | undefined;
  };

export default function useRoomQuestions({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  dataroomId,
  status,
  priority,
  assignedToId,
  isPublished,
  documentId,
  folderId,
  sort,
  askedBy,
  askedViewerId,
  askedUserId,
  page = 1,
  perPage = 10,
  enabled = true,
}: RoomQuestionsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && dataroomId;

  const key = orgDataKey(
    queryEnabled
      ? roomQuestionsUrl(dataroomId, {
          sort: sort ? JSON.stringify(sort) : undefined,
          askedBy,
          askedViewerId,
          askedUserId,
          page,
          perPage,
          status,
          priority,
          assignedToId,
          isPublished,
          documentId,
          folderId,
        })
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<WireRoomQuestions>(
      key,
      "hooks/query/content/useRoomQuestions:key",
      (url, init) => fetcherSchema(url, roomQuestionsResponseSchema, init),
    ),
    select: reviveQuestionDates,
    placeholderData: keepPreviousData(key),
  });

  return {
    questions: data?.questions ?? EMPTY_QUESTIONS,
    total: data?.total ?? 0,
    isPending: queryPending(key, data, error),
    isFetching,
    error,
    refetch,
  };
}
