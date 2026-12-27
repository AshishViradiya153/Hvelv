"use client";

import { skipToken, useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { assetTokenEpoch, viewAssetFetcherSchema } from "@/features/viewer";
import { disabledQueryKey, queryPending } from "@/lib/query/options";

interface DocumentPage {
  pageNumber: number;
  url: string | null;
  metadata?: unknown;
}

const EMPTY_PAGES: DocumentPage[] = [];

export interface AgreementPages {
  hasPages: boolean;
  pageCount: number | null;
  pages: DocumentPage[];
  hasMore: boolean;
  documentId?: string | undefined;
  documentVersionId?: string | null | undefined;
  offset?: number | undefined;
  limit?: number | undefined;
}

const agreementPagesSchema = z.object({
  hasPages: z.boolean(),
  pageCount: z.number().nullable(),
  pages: z.array(
    z.object({
      pageNumber: z.number(),
      url: z.string().nullable(),
      metadata: z.unknown().optional(),
    }),
  ),
  hasMore: z.boolean(),
  documentId: z.string().optional(),
  documentVersionId: z.string().nullable().optional(),
  offset: z.number().optional(),
  limit: z.number().optional(),
});

interface AgreementPagesOptions {
  linkId: string | null;
  enabled?: boolean | undefined;
  assetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
}

export default function useAgreementPages({
  linkId,
  enabled = true,
  assetToken,
  previewToken,
}: AgreementPagesOptions) {
  const queryEnabled = Boolean(
    enabled && linkId && (assetToken || previewToken),
  );

  let key: string | null = null;
  if (queryEnabled && linkId) {
    const params = new URLSearchParams({
      offset: "0",
      limit: "50",
      fields: "pagesMeta",
      includePageMetadata: "false",
    });
    key = `/api/view/${linkId}/agreement/pages?${params.toString()}`;
  }

  // Token epochs in the key (mirrors the QA hooks): a corrected password
  // mints a new token, and the previous token's cached pages must not be
  // served for it within staleTime. Epochs are hashes, never raw secrets.
  const queryKey = key
    ? ([
        key,
        linkId,
        assetTokenEpoch(assetToken),
        assetTokenEpoch(previewToken),
      ] as const)
    : disabledQueryKey("hooks/query/useAgreementPages:key");

  const {
    data: pageRecords,
    isFetching,
    error,
    refetch,
  } = useQuery<AgreementPages>({
    queryKey,
    // Rendered pages are immutable for a version; only readiness can
    // change, so cache ready results and recheck while nothing shows yet.
    staleTime: (query) => (query.state.data?.hasPages ? 5 * 60 * 1000 : 0),
    queryFn: key
      ? async ({ signal }) => {
          if (!linkId) {
            throw new Error("Agreement pages require a link");
          }
          const first = await viewAssetFetcherSchema(
            linkId,
            key,
            agreementPagesSchema,
            assetToken,
            signal,
          );
          if (!first.hasMore) return first;
          // The server clamps page size; accumulate the full list for the
          // sidebar. Remaining offsets are known from pageCount — fetch
          // in bounded parallel batches instead of serially.
          const pages = [...first.pages];
          const pageCount = first.pageCount;
          let nextOffset = (first.offset ?? 0) + first.pages.length;
          while (pages.length < 5000) {
            const batchOffsets = Array.from(
              { length: 8 },
              (_, i) => nextOffset + i * 50,
            ).filter((offset) => pageCount == null || offset < pageCount);
            if (batchOffsets.length === 0) break;
            const results = await Promise.all(
              batchOffsets.map((offset) => {
                const params = new URLSearchParams({
                  offset: String(offset),
                  limit: "50",
                  fields: "pagesMeta",
                  includePageMetadata: "false",
                });
                return viewAssetFetcherSchema(
                  linkId,
                  `/api/view/${linkId}/agreement/pages?${params.toString()}`,
                  agreementPagesSchema,
                  assetToken,
                  signal,
                );
              }),
            );
            let exhausted = false;
            for (const next of results) {
              if (next.pages.length === 0 || !next.hasMore) {
                exhausted = true;
                if (next.pages.length > 0) pages.push(...next.pages);
                break;
              }
              pages.push(...next.pages);
            }
            nextOffset += batchOffsets.length * 50;
            if (exhausted) break;
          }
          return { ...first, pages, pageCount, hasMore: false, offset: 0 };
        }
      : skipToken,
  });

  return {
    pages: pageRecords?.pages ?? EMPTY_PAGES,
    pageCount: pageRecords?.pageCount ?? null,
    hasPages: pageRecords?.hasPages ?? false,
    isPending: queryPending(key, pageRecords, error),
    isFetching,
    error,
    refetch,
  };
}
