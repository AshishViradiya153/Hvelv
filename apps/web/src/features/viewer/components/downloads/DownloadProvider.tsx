"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

import {
  downloadListPath,
  nextDownloadCursor,
  type DownloadListScope,
} from "./downloadClient";
import { mergeDownloadRows } from "./downloadJob";
import {
  DOWNLOAD_MAX_ERROR_POLLS,
  DOWNLOAD_POLL_ACTIVE_MS,
  DOWNLOAD_POLL_ERROR_MS,
  downloadJobSchema,
  isDownloadActive,
  type DownloadJob,
} from "./types";

type DownloadContextValue = {
  downloads: DownloadJob[];
  dockDownloads: DownloadJob[];
  activeCount: number;
  isLoading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
  isDockOpen: boolean;
  openDock: (jobId?: string) => void;
  closeDock: () => void;
  highlightJobId: string | null;
};

const EMPTY_DOWNLOADS: DownloadJob[] = [];

/** A highlighted job is a one-shot cue, not a permanent pin. */
const HIGHLIGHT_TTL_MS = 8_000;

const downloadsEnvelopeSchema = z.object({
  data: z.array(downloadJobSchema).optional(),
});

async function loadDownloads(
  url: string,
  init?: RequestInit,
): Promise<DownloadJob[]> {
  const res = await fetcherSchema(url, downloadsEnvelopeSchema, init);
  return res.data ?? [];
}

const DownloadContext = createContext<DownloadContextValue | null>(null);

export function DownloadProvider({ children }: { children: ReactNode }) {
  const [isDockOpen, setDockOpen] = useState(false);
  const [highlightJobId, setHighlightJobId] = useState<string | null>(null);
  const { organizationSlug, organizationId } = useOrgQueryIdentity({});

  // One merged listing (space=all): the server partitions rows with
  // isPersonal/isOwner flags, so the dock needs a single poll instead of
  // two overlapping queries.
  const scopedKey = orgDataKey(
    "/api/internal/downloads?limit=100&space=all",
    organizationSlug,
    organizationId,
  );
  const query = useQuery({
    ...apiQueryOptions<DownloadJob[]>(
      scopedKey,
      "viewer/downloads:all",
      loadDownloads,
    ),
    refetchInterval: (query) => {
      if (query.state.status === "error") {
        return query.state.fetchFailureCount >= DOWNLOAD_MAX_ERROR_POLLS
          ? false
          : DOWNLOAD_POLL_ERROR_MS;
      }
      const downloads = query.state.data;
      if (!downloads) return false;
      // Only active rows need polling: an idle open dock refetches once on
      // open (effect below) and must not poll forever.
      return downloads.some(isDownloadActive) ? DOWNLOAD_POLL_ACTIVE_MS : false;
    },
    staleTime: 0,
  });

  const allDownloads = useMemo(
    () => query.data ?? EMPTY_DOWNLOADS,
    [query.data],
  );
  const downloads = useMemo(
    () => allDownloads.filter((row) => !row.isPersonal),
    [allDownloads],
  );
  const dockDownloads = useMemo(() => [...allDownloads], [allDownloads]);

  const activeCount = useMemo(
    () => downloads.filter(isDownloadActive).length,
    [downloads],
  );

  const { refetch } = query;
  const refresh = useCallback(async () => {
    await refetch();
  }, [refetch]);

  useEffect(() => {
    if (!isDockOpen) return;
    void refetch();
  }, [isDockOpen, refetch]);

  const openDock = useCallback((jobId?: string) => {
    if (jobId) setHighlightJobId(jobId);
    setDockOpen(true);
  }, []);

  const closeDock = useCallback(() => {
    setDockOpen(false);
    setHighlightJobId(null);
  }, []);

  useEffect(() => {
    if (!highlightJobId) return;
    const timer = setTimeout(() => setHighlightJobId(null), HIGHLIGHT_TTL_MS);
    return () => clearTimeout(timer);
  }, [highlightJobId]);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const jobId = (
        e as CustomEvent<{ jobId?: string | undefined } | undefined>
      ).detail?.jobId;
      openDock(jobId);
    };
    const onRefresh = () => void refresh();
    window.addEventListener("team-downloads:open", onOpen);
    window.addEventListener("team-downloads:refresh", onRefresh);
    return () => {
      window.removeEventListener("team-downloads:open", onOpen);
      window.removeEventListener("team-downloads:refresh", onRefresh);
    };
  }, [openDock, refresh]);

  const value = useMemo(
    () => ({
      downloads,
      dockDownloads,
      activeCount,
      isLoading: scopedKey !== null && query.isPending,
      error: query.error,
      refresh,
      isDockOpen,
      openDock,
      closeDock,
      highlightJobId,
    }),
    [
      downloads,
      dockDownloads,
      activeCount,
      scopedKey,
      query.isPending,
      query.error,
      refresh,
      isDockOpen,
      openDock,
      closeDock,
      highlightJobId,
    ],
  );

  return (
    <DownloadContext.Provider value={value}>
      {children}
    </DownloadContext.Provider>
  );
}

export function useDownloads(): DownloadContextValue {
  const ctx = useContext(DownloadContext);
  if (!ctx)
    throw new Error("useDownloads must be used inside DownloadProvider");
  return ctx;
}

export function useOptionalDownloads(): DownloadContextValue | null {
  return useContext(DownloadContext);
}

const downloadPageSchema = z.object({
  data: z.array(downloadJobSchema).optional(),
  pagination: z
    .object({ nextCursor: z.string().nullable().optional() })
    .optional(),
});

type DownloadPage = { rows: DownloadJob[]; nextCursor: string | null };

async function loadDownloadPage(
  url: string,
  init?: RequestInit,
): Promise<DownloadPage> {
  const res = await fetcherSchema(url, downloadPageSchema, init);
  return {
    rows: res.data ?? [],
    nextCursor: nextDownloadCursor(res.pagination),
  };
}

/** Cursor-paged downloads listing for a space or room. The dashboard used to
 *  fetch one capped page and discard the cursor, silently hiding older rows. */
export function useDownloadJobs(
  scope: DownloadListScope & { enabled?: boolean | undefined },
) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({});
  const firstUrl = orgDataKey(
    downloadListPath(scope),
    organizationSlug,
    organizationId,
  );
  const enabled = (scope.enabled ?? true) && firstUrl !== null;

  /* eslint-disable @tanstack/query/exhaustive-deps -- firstUrl already encodes the scope and org identity */
  const query = useInfiniteQuery({
    queryKey: [firstUrl ?? "disabled", "download-pages"],
    queryFn: ({ pageParam, signal }) => {
      const url = orgDataKey(
        downloadListPath(scope, pageParam),
        organizationSlug,
        organizationId,
      );
      if (!url) throw new Error("Missing org scope for downloads");
      return loadDownloadPage(url, { signal });
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled,
    staleTime: 0,
    refetchInterval: (query) => {
      if (query.state.status === "error") {
        return query.state.fetchFailureCount >= DOWNLOAD_MAX_ERROR_POLLS
          ? false
          : DOWNLOAD_POLL_ERROR_MS;
      }
      const pages = query.state.data?.pages;
      if (!pages) return false;
      return pages.some((page) => page.rows.some(isDownloadActive))
        ? DOWNLOAD_POLL_ACTIVE_MS
        : false;
    },
  });
  /* eslint-enable @tanstack/query/exhaustive-deps */

  const downloads = useMemo(() => {
    const pages = query.data?.pages;
    if (!pages) return EMPTY_DOWNLOADS;
    return mergeDownloadRows(pages.map((page) => page.rows));
  }, [query.data]);

  const { refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = query;
  const refresh = useCallback(async () => {
    await refetch();
  }, [refetch]);
  const loadMore = useCallback(async () => {
    await fetchNextPage();
  }, [fetchNextPage]);

  return {
    downloads,
    isLoading: enabled && query.isPending,
    isFetching: enabled && query.isFetching,
    error: query.error,
    hasMore: hasNextPage,
    isFetchingMore: isFetchingNextPage,
    refresh,
    loadMore,
  };
}
