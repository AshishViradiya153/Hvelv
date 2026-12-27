"use client";

import { useEffect, useMemo, useRef } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { isInvalidCursorError } from "@/features/content";
import type { PublishedQAPage } from "@/features/content/server";
import { assetTokenEpoch, viewAssetFetcherSchema } from "@/features/viewer";
import { disabledQueryKey } from "@/lib/query/options";

const publishedQAAnswerSchema = z.object({
  id: z.string(),
  answer: z.string(),
  createdAt: z.coerce.date(),
});

const publishedQAPageSchema = z.object({
  publishedQA: z.array(
    z.object({
      id: z.string(),
      question: z.string(),
      answers: z.array(publishedQAAnswerSchema),
      answerCount: z.number(),
      answersCursor: z.string().nullable(),
      createdAt: z.coerce.date(),
    }),
  ),
  total: z.number(),
  nextCursor: z.string().nullable(),
});

const EMPTY_PAGES: PublishedQAPage[] = [];

export interface PublishedQAScope {
  dataroomId?: string | undefined;
  linkId?: string | undefined;
  assetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
  enabled?: boolean | undefined;
}

function publishedQaKey(params: {
  dataroomId: string;
  linkId: string;
  assetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
  summary?: boolean | undefined;
}): string | null {
  const { dataroomId, linkId, assetToken, previewToken, summary } = params;
  if (!assetToken && !previewToken) return null;

  const search = new URLSearchParams({ linkId });
  if (summary) search.set("summary", "1");
  return `/api/view/datarooms/${dataroomId}/published-qa?${search.toString()}`;
}

export default function usePublishedQA({
  dataroomId,
  linkId,
  assetToken,
  previewToken,
  enabled = true,
}: PublishedQAScope) {
  const queryEnabled = enabled && dataroomId && linkId;

  const key = queryEnabled
    ? publishedQaKey({
        dataroomId,
        linkId,
        assetToken,
        previewToken,
      })
    : null;

  const queryKey = useMemo(
    () =>
      key
        ? ([
            key,
            linkId,
            assetTokenEpoch(assetToken),
            assetTokenEpoch(previewToken),
          ] as const)
        : disabledQueryKey("usePublishedQA"),
    [key, linkId, assetToken, previewToken],
  );
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => {
      if (!linkId || !key) {
        throw new Error("Published QA query is not ready");
      }
      return viewAssetFetcherSchema(
        linkId,
        pageParam ? `${key}&cursor=${encodeURIComponent(pageParam)}` : key,
        publishedQAPageSchema,
        assetToken,
        signal,
      );
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: Boolean(key),
  });
  const queryClient = useQueryClient();
  // One recovery attempt per query key: a per-error guard would loop if
  // the server rejects even the first-page (null-cursor) refetch.
  const recoveredForRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isInvalidCursorError(query.error)) return;
    const recoveryKey = `${queryKey[0]}|${assetTokenEpoch(assetToken)}|${assetTokenEpoch(previewToken)}|${query.data?.pages.length ?? 0}`;
    if (recoveredForRef.current === recoveryKey) return;
    recoveredForRef.current = recoveryKey;
    void queryClient.resetQueries({ queryKey });
  }, [
    query.error,
    queryClient,
    queryKey,
    query.data?.pages.length,
    assetToken,
    previewToken,
  ]);

  const pages = query.data?.pages ?? EMPTY_PAGES;
  // flatMap mints a new array every render; memoize on the pages identity.
  const publishedQA = useMemo(
    () => pages.flatMap((page) => page.publishedQA),
    [pages],
  );

  return {
    publishedQA,
    total: pages[0]?.total ?? 0,
    hasMore: query.hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    loadMore: () => query.fetchNextPage(),
    isPending: Boolean(key) && query.isPending,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
  };
}

export { publishedQaKey };
