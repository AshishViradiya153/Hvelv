"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import {
  publishedQaKey,
  type PublishedQAScope,
} from "@/features/datarooms/hooks/qa/usePublishedQA";
import { viewAssetFetcherSchema } from "@/features/viewer";
import { apiQueryOptions, queryPending } from "@/lib/query/options";

interface HasPublishedQA {
  hasPublished: boolean;
}

const hasPublishedQASchema = z.object({ hasPublished: z.boolean() });

export default function useHasPublishedQA({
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
        summary: true,
      })
    : null;

  const { data, isFetching, error } = useQuery({
    ...apiQueryOptions<HasPublishedQA>(
      key,
      "hooks/query/content/useHasPublishedQA:key",
      (url, init) => {
        if (!linkId) {
          throw new Error("Published QA summary query is not ready");
        }
        return viewAssetFetcherSchema(
          linkId,
          url,
          hasPublishedQASchema,
          assetToken,
          init?.signal,
        );
      },
    ),
  });

  return {
    hasPublished: data?.hasPublished ?? false,
    isPending: queryPending(key, data, error),
    isFetching,
    error,
  };
}
