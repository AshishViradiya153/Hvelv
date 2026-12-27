"use client";

import { useEffect, useMemo, useRef } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { isInvalidCursorError } from "@/features/content";
import type { PublishedAnswerPage } from "@/features/content/server";
import { assetTokenEpoch, viewAssetFetcherSchema } from "@/features/viewer";
import { disabledQueryKey } from "@/lib/query/options";

const publishedAnswerPageSchema = z.object({
  answers: z.array(
    z.object({
      id: z.string(),
      answer: z.string(),
      createdAt: z.coerce.date(),
    }),
  ),
  hasMore: z.boolean(),
  nextCursor: z.string().nullable(),
});

const EMPTY_ANSWERS: PublishedAnswerPage["answers"] = [];

interface QuestionAnswersScope {
  dataroomId: string;
  questionId: string;
  linkId?: string | undefined;
  assetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
  /** Continue after this answer, from the list's `answersCursor`. */
  after?: string | null | undefined;
}

function answersUrl(
  scope: {
    dataroomId: string;
    questionId: string;
    linkId: string;
    previewToken?: string | null | undefined;
  },
  cursor?: string | null,
): string {
  const search = new URLSearchParams({ linkId: scope.linkId });
  if (cursor) search.set("cursor", cursor);
  return `/api/view/datarooms/${scope.dataroomId}/published-qa/${scope.questionId}/answers?${search}`;
}

/** The rest of a question's thread, one page at a time. */
export default function useQuestionAnswers({
  dataroomId,
  questionId,
  linkId,
  assetToken,
  previewToken,
  after,
}: QuestionAnswersScope) {
  const queryEnabled = Boolean(
    dataroomId && questionId && linkId && (assetToken || previewToken),
  );
  const scope = { dataroomId, questionId, linkId: linkId ?? "", previewToken };
  const baseUrl = queryEnabled ? answersUrl(scope) : null;

  const queryKey = useMemo(
    () =>
      baseUrl
        ? ([
            baseUrl,
            linkId,
            after ?? null,
            assetTokenEpoch(assetToken),
            assetTokenEpoch(previewToken),
          ] as const)
        : disabledQueryKey("useQuestionAnswers"),
    [baseUrl, linkId, after, assetToken, previewToken],
  );
  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- scope fields are encoded in baseUrl + linkId + epochs
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => {
      if (!linkId) {
        throw new Error("Question answers query is not ready");
      }
      return viewAssetFetcherSchema(
        linkId,
        answersUrl(scope, pageParam),
        publishedAnswerPageSchema,
        assetToken,
        signal,
      );
    },
    initialPageParam: after ?? null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: queryEnabled,
  });

  const queryClient = useQueryClient();
  // One recovery attempt per initial cursor: resetting refetches page 1
  // with `after` as its pageParam, so if `after` itself is the invalid
  // cursor a per-error guard would loop forever (new error each time).
  const recoveredForRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isInvalidCursorError(query.error)) return;
    const recoveryKey = `${queryKey[0]}|${after ?? ""}|${assetTokenEpoch(assetToken)}|${assetTokenEpoch(previewToken)}|${query.data?.pages.length ?? 0}`;
    if (recoveredForRef.current === recoveryKey) return;
    recoveredForRef.current = recoveryKey;
    void queryClient.resetQueries({ queryKey });
  }, [
    after,
    query.error,
    queryClient,
    queryKey,
    query.data?.pages.length,
    assetToken,
    previewToken,
  ]);

  async function loadMore() {
    if (query.data) await query.fetchNextPage();
    else await query.refetch();
  }

  // flatMap mints a new array every render; memoize on the data identity.
  const answers = useMemo(
    () => query.data?.pages.flatMap((page) => page.answers) ?? EMPTY_ANSWERS,
    [query.data],
  );

  return {
    answers,
    hasMore: query.hasNextPage,
    isPending: queryEnabled && query.isPending,
    isLoadingMore: query.isFetchingNextPage,
    error: query.error,
    loadMore,
  };
}
