"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { msgTr, type MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { readDownloadError } from "@/features/viewer/components/downloads/downloadClient";
import {
  DOWNLOAD_MAX_ERROR_POLLS,
  DOWNLOAD_POLL_ACTIVE_MS,
  DOWNLOAD_POLL_ERROR_MS,
  isDownloadActive,
  type DownloadJob,
} from "@/features/viewer/components/downloads/types";
import { viewAssetAuthHeaders } from "@/features/viewer/shared/view/auth/gate/viewAssetClientAuth.ts";
import { createActionKey } from "@/lib/query/mutations";
import {
  getAssetToken,
  subscribeAssetToken,
} from "@/lib/tracking/syncViewAssetCookie";

const EMPTY_DOWNLOADS: DownloadJob[] = [];

/** Cache epoch for the current asset token (never the raw secret). */
function tokenEpoch(token: string | null): string {
  if (!token) return "none";
  let hash = 5381;
  for (let i = 0; i < token.length; i++) {
    hash = ((hash << 5) + hash + token.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

async function readJson<T>(
  res: Response,
  fallback: string,
  translate?: MsgTr | undefined,
): Promise<T> {
  if (!res.ok)
    throw new Error(await readDownloadError(res, fallback, translate));
  const body: unknown = await res.json();
  if (typeof body !== "object" || body === null) {
    throw new Error(`Invalid ${fallback} response`);
  }
  return body as T;
}

export function useDownloadsList(args: {
  linkId: string;
  viewId?: string | undefined;
  viewAssetToken?: string | undefined;
  enabled?: boolean | undefined;
}) {
  const { linkId, viewId, viewAssetToken, enabled = true } = args;
  const { t, i18n } = useLingui();
  // One global remint loop owns the token; this panel only follows it.
  const subscribeToken = useCallback(
    (onChange: () => void) => subscribeAssetToken(linkId, onChange),
    [linkId],
  );
  const tokenSnapshot = useCallback(
    () => getAssetToken(linkId) ?? viewAssetToken ?? null,
    [linkId, viewAssetToken],
  );
  const activeToken = useSyncExternalStore(
    subscribeToken,
    tokenSnapshot,
    tokenSnapshot,
  );

  const ready = enabled && Boolean(viewId && activeToken);

  /* eslint-disable @tanstack/query/exhaustive-deps -- locale is in the key; the i18n instance itself is stable */
  const query = useQuery({
    // Epoch segment: a reminted asset token is a new cache scope, so an
    // expired-token error/list can't stick after the global remint loop
    // rotates the token (the fetch itself reads the live store token).
    queryKey: [
      `fr-viewer-downloads:${linkId}:${viewId ?? ""}:${tokenEpoch(activeToken)}:${i18n.locale}`,
    ],
    queryFn: async ({ signal }) => {
      const qs = new URLSearchParams({ viewId: viewId as string, limit: "50" });
      const res = await fetch(`/api/view/${linkId}/downloads?${qs}`, {
        credentials: "same-origin",
        headers: viewAssetAuthHeaders(getAssetToken(linkId) ?? activeToken),
        signal,
      });
      const data = await readJson<{ downloads: DownloadJob[] }>(
        res,
        msgTr(i18n)(msg`Failed to load downloads`),
        msgTr(i18n),
      );
      return data.downloads;
    },
    enabled: ready,
    placeholderData: (previous, previousQuery) => {
      const prevKey = previousQuery?.queryKey[0];
      return typeof prevKey === "string" &&
        previousQuery?.state.status === "success" &&
        prevKey.startsWith(`fr-viewer-downloads:${linkId}:${viewId ?? ""}:`)
        ? previous
        : undefined;
    },
    refetchInterval: (query) => {
      // A persistent error must not poll forever off cached active rows
      // (same cap as the team downloads provider).
      if (query.state.status === "error") {
        return query.state.fetchFailureCount >= DOWNLOAD_MAX_ERROR_POLLS
          ? false
          : DOWNLOAD_POLL_ERROR_MS;
      }
      const downloads = query.state.data;
      if (!downloads?.some(isDownloadActive)) return false;
      return DOWNLOAD_POLL_ACTIVE_MS;
    },
    staleTime: 0,
    retry: false,
  });
  /* eslint-enable @tanstack/query/exhaustive-deps */

  const downloads = useMemo(() => query.data ?? EMPTY_DOWNLOADS, [query.data]);

  const activeCount = useMemo(
    () => downloads.filter(isDownloadActive).length,
    [downloads],
  );

  const refetch = query.refetch;
  useEffect(() => {
    if (!ready) return;
    const onRefresh = () => void refetch();
    window.addEventListener("viewer-downloads:refresh", onRefresh);
    return () =>
      window.removeEventListener("viewer-downloads:refresh", onRefresh);
  }, [ready, refetch]);

  const refresh = useCallback(
    async (options?: { notify?: boolean | undefined }) => {
      try {
        const result = await refetch();
        if (options?.notify && result.error) {
          toast.error(
            result.error instanceof Error
              ? result.error.message
              : t`Failed to load downloads`,
          );
        }
      } catch (err) {
        if (!options?.notify) return;
        toast.error(
          err instanceof Error ? err.message : t`Failed to load downloads`,
        );
      }
    },
    [refetch, t],
  );

  return {
    downloads,
    isLoading: query.isPending && ready,
    isFetching: query.isFetching && ready,
    error: query.error,
    activeCount,
    refresh,
    activeToken,
  };
}

export async function mintViewerDownloadUrl(args: {
  linkId: string;
  viewId: string;
  viewAssetToken: string;
  jobId: string;
  translate: MsgTr;
}): Promise<{ url: string; fileName: string }> {
  const qs = new URLSearchParams({
    viewId: args.viewId,
    downloadActionId: createActionKey(),
    eventTime: String(Date.now()),
  });
  const res = await fetch(
    `/api/view/${args.linkId}/downloads/${args.jobId}/url?${qs}`,
    {
      credentials: "same-origin",
      headers: viewAssetAuthHeaders(args.viewAssetToken),
    },
  );
  return readJson(
    res,
    args.translate(msg`Download unavailable`),
    args.translate,
  );
}
