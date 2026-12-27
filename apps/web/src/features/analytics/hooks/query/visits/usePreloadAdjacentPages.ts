"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";

interface PreloadAdjacentPagesOptions {
  organizationSlug: string | null | undefined;
  organizationId?: string | null | undefined;
  documentId: string | null | undefined;
  pageNumber: number | null;
  versionNumber?: number | null | undefined;
  imageUrl: string | null;
  isImageDocument?: boolean | undefined;
  enabled?: boolean | undefined;
}

type PageImages = {
  pages: Array<{ pageNumber: number; url: string | null }>;
};

export const pageImagesSchema = z.object({
  pages: z.array(
    z.object({ pageNumber: z.number(), url: z.string().nullable() }),
  ),
});

export const pageImagesResponseSchema = z
  .object({ data: pageImagesSchema })
  .transform((v) => v.data);

export function usePreloadAdjacentPages({
  organizationSlug,
  organizationId,
  documentId,
  pageNumber,
  versionNumber,
  imageUrl,
  isImageDocument = false,
  enabled = true,
}: PreloadAdjacentPagesOptions) {
  const queryClient = useQueryClient();

  React.useEffect(() => {
    if (
      !enabled ||
      isImageDocument ||
      !imageUrl ||
      !organizationSlug ||
      !documentId ||
      !pageNumber ||
      pageNumber <= 0
    )
      return;

    const preloadPages = [pageNumber - 1, pageNumber + 1].filter((p) => p > 0);

    for (const adjacent of preloadPages) {
      const queryParams = new URLSearchParams({
        offset: String(adjacent - 1),
        limit: "1",
        fields: "pagesOnly",
      });
      if (versionNumber !== null && versionNumber !== undefined) {
        queryParams.set("versionNumber", String(versionNumber));
      }

      const key = orgDataKey(
        `/api/v1/documents/${documentId}/pages?${queryParams.toString()}`,
        organizationSlug,
        organizationId,
      );
      if (!key) continue;

      void queryClient
        .query({
          ...apiQueryOptions<PageImages>(
            key,
            "hooks/query/analytics/usePreloadAdjacentPages:key",
            (url, init) => fetcherSchema(url, pageImagesResponseSchema, init),
          ),
          staleTime: 60_000,
        })
        .catch(() => {});
    }
  }, [
    enabled,
    isImageDocument,
    imageUrl,
    organizationSlug,
    organizationId,
    documentId,
    pageNumber,
    versionNumber,
    queryClient,
  ]);
}
