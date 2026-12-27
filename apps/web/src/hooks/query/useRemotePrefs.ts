"use client";

import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";

import type { DataroomNewContentPolicy } from "@/features/datarooms/server/rooms/newContentPolicy";
import { fetcher } from "@/lib/fetcher";
import { setKeyData } from "@/lib/query/invalidation";
import { apiQueryOptions } from "@/lib/query/options";

const USER_PREFERENCES_KEY = "/api/user/preferences" as const;

export interface RemotePrefsPayload {
  timezone: string | null;
  language: string | null;
  dateFormat: string | null;
  timeFormat: string | null;
  dataroomNewContentPermissionPolicy: DataroomNewContentPolicy;
}

function preferencesFetcher(url: string, init?: RequestInit) {
  return fetcher<RemotePrefsPayload>(url, {
    credentials: "include",
    ...(init?.signal !== undefined ? { signal: init.signal } : {}),
  });
}

export function useRemotePrefs(enabled: boolean) {
  const { data, error, isFetching, isPending, refetch } = useQuery({
    ...apiQueryOptions<RemotePrefsPayload>(
      enabled ? USER_PREFERENCES_KEY : null,
      "hooks/query/useRemotePrefs:enabled",
      preferencesFetcher,
    ),
  });

  const setRemotePrefs = useCallback(
    (
      updater:
        | RemotePrefsPayload
        | ((prev: RemotePrefsPayload | undefined) => RemotePrefsPayload),
    ) => setKeyData(USER_PREFERENCES_KEY, updater),
    [],
  );

  return {
    data,
    error,
    isFetching,
    isPending,
    refetch,
    setRemotePrefs,
  };
}
