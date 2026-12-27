"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { viewAssetAuthHeaders } from "@/features/viewer/shared/view/auth/gate/viewAssetClientAuth.ts";
import type { PdfSearchMatch } from "@/lib/pdf/searchTypes";
import { fetchWithRemint } from "@/lib/tracking/syncViewAssetCookie";

export type { PdfSearchMatch };

interface PdfSearchOptions {
  documentId: string;
  linkId?: string | undefined;
  viewId?: string | undefined;
  assetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
  versionNumber?: number | null | undefined;
  enabled?: boolean | undefined;
}

interface PdfSearchResponse {
  matches?: PdfSearchMatch[] | undefined;
}

const MAX_SEARCH_CACHE_SIZE = 20;

export function usePdfSearch({
  documentId,
  linkId,
  viewId,
  assetToken,
  previewToken,
  versionNumber,
  enabled = true,
}: PdfSearchOptions) {
  const { t } = useLingui();
  const [isSearching, setIsSearching] = React.useState(false);

  const abortControllerRef = React.useRef<AbortController | null>(null);
  const searchCacheRef = React.useRef<Map<string, PdfSearchMatch[]>>(new Map());
  const docKey = `${documentId}:${versionNumber ?? ""}`;

  const canSearch = Boolean(
    enabled && documentId && linkId && viewId && (assetToken || previewToken),
  );

  const searchResetKey = `${canSearch}|${docKey}`;
  const [prevSearchResetKey, setPrevSearchResetKey] =
    React.useState(searchResetKey);
  if (searchResetKey !== prevSearchResetKey) {
    setPrevSearchResetKey(searchResetKey);
    setIsSearching(false);
  }

  React.useEffect(() => {
    // Invalidate in-flight work on doc/permission change.
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    searchCacheRef.current.clear();
  }, [canSearch, docKey]);

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const search = React.useCallback(
    async (query: string): Promise<PdfSearchMatch[]> => {
      if (!canSearch) return [];

      const trimmedQuery = query.trim();
      if (!trimmedQuery) return [];

      if (!linkId || !viewId) {
        throw new Error("linkId and viewId are required for PDF search");
      }

      const cacheKey = `${linkId}:${viewId}:${docKey}:${trimmedQuery.toLowerCase()}`;
      const cached = searchCacheRef.current.get(cacheKey);
      if (cached) {
        searchCacheRef.current.delete(cacheKey);
        searchCacheRef.current.set(cacheKey, cached);
        return cached;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsSearching(true);

      try {
        const searchParams = new URLSearchParams();
        searchParams.set("viewId", viewId);
        searchParams.set("q", trimmedQuery);
        if (versionNumber) {
          searchParams.set("versionNumber", versionNumber.toString());
        }

        const url = `/api/view/${linkId}/pdf-search?${searchParams.toString()}`;
        const response = await fetchWithRemint(
          linkId,
          url,
          {
            signal: controller.signal,
            headers: viewAssetAuthHeaders(assetToken),
          },
          { assetToken, documentId },
        );

        if (controller.signal.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }

        if (!response.ok) {
          const status = response.status;
          let message = t`Failed to search PDF (${status})`;
          try {
            const body = (await response.json()) as unknown;
            const { readRestErrorBody } =
              await import("@/lib/api/clientErrors");
            message = readRestErrorBody(body, response.status, message).message;
          } catch {
            // Non-JSON error body: keep the status-based message.
          }
          throw new Error(message);
        }

        const rawBody: unknown = await response.json();
        const data = rawBody as PdfSearchResponse;
        const results = data.matches ?? [];

        const cache = searchCacheRef.current;
        cache.delete(cacheKey);
        cache.set(cacheKey, results);
        while (cache.size > MAX_SEARCH_CACHE_SIZE) {
          const oldestKey = cache.keys().next().value;
          if (oldestKey === undefined) break;
          cache.delete(oldestKey);
        }

        return results;
      } catch (err) {
        if (controller.signal.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }
        throw err;
      } finally {
        // Only the still-current search clears the spinner: a superseded
        // search must not clear the spinner of the search that replaced it.
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          setIsSearching(false);
        }
      }
    },
    [
      canSearch,
      docKey,
      linkId,
      viewId,
      assetToken,
      versionNumber,
      documentId,
      t,
    ],
  );

  const cancelSearch = React.useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsSearching(false);
  }, []);

  return {
    isReady: canSearch,
    isSearching,
    search,
    cancelSearch,
  };
}

export function findPdfSearchMatchIndex(
  matches: PdfSearchMatch[],
  match: PdfSearchMatch,
): number {
  return matches.findIndex(
    (candidate) =>
      candidate.pageNumber === match.pageNumber &&
      candidate.text === match.text &&
      candidate.bbox.x === match.bbox.x &&
      candidate.bbox.y === match.bbox.y,
  );
}
