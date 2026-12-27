"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { StorageImportJobStatus } from "@hvelv/db/enums";
import { asOrganizationId } from "@hvelv/shared/lib/ids";
import { Checkbox } from "@hvelv/ui/components/checkbox";
import {
  ChevronRight,
  Copy,
  FileStack,
  Folder,
  FolderOpen,
  LockerIcon,
} from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import {
  getStorageImportJob,
  listStorageImportPrefix,
} from "@/lib/actions/orgStorageImport";
import type { ImportDestinationMode } from "@/lib/storage/import/types";

export type JobView = {
  id: string;
  status: StorageImportJobStatus;
  errorMessage: string | null;
  stats: {
    listed: number;
    copied: number;
    skipped: number;
    failed: number;
    bytesCopied: number;
    roomsCreated: string[];
    skippedItems: Array<{ key: string; reason: string }>;
    failedItems: Array<{ key: string; error: string }>;
  } | null;
};

export function BrowseListSkeleton({
  rows = 8,
}: {
  rows?: number | undefined;
}) {
  return (
    <div className="flex flex-col gap-0.5 px-2 py-1" aria-busy="true">
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex items-center gap-3 rounded-md px-4 py-2.5"
        >
          <Checkbox checked={false} disabled tabIndex={-1} aria-hidden />
          <button type="button" disabled className="flex flex-1 gap-2">
            <Folder className="size-4 shrink-0" />
            <Skeleton className="h-4 max-w-full flex-1" />
          </button>
          <button type="button" disabled aria-hidden className="p-1 opacity-60">
            <ChevronRight className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export const MODE_ORDER: ImportDestinationMode[] = [
  "library",
  "one_room",
  "many_rooms",
  "existing_room",
];

export const MODE_ICONS = {
  library: FileStack,
  one_room: LockerIcon,
  many_rooms: Copy,
  existing_room: FolderOpen,
} as const;

export function cacheKey(prefix: string, token?: string | null) {
  return `${prefix}\0${token ?? ""}`;
}

/** Poll every 2s; stall after 5 consecutive failures (manual retry).
 *  First fetch fires immediately on enable. */
export function useImportJobPoll(args: {
  open: boolean;
  step: string;
  jobId: string | null;
  jobStatus: string | null;
  organizationId: string;
  onJob: (job: JobView) => void;
  onPollError: () => void;
}): {
  pollStalled: boolean;
  retryPoll: () => void;
  invalidatePoll: () => void;
} {
  const queryClient = useQueryClient();
  const [pollStalledFor, setPollStalledFor] = React.useState<string | null>(
    null,
  );
  const pollStalled = pollStalledFor !== null && pollStalledFor === args.jobId;
  const failuresRef = React.useRef(0);
  const lastErrorRef = React.useRef<unknown>(null);
  const onJobRef = React.useRef(args.onJob);
  React.useEffect(() => {
    onJobRef.current = args.onJob;
  }, [args.onJob]);
  const onPollErrorRef = React.useRef(args.onPollError);
  React.useEffect(() => {
    onPollErrorRef.current = args.onPollError;
  }, [args.onPollError]);

  const terminal =
    args.jobStatus === "COMPLETED" ||
    args.jobStatus === "FAILED" ||
    args.jobStatus === "CANCELLED";
  const queryKey = React.useMemo(
    () => ["storage-import-job", args.organizationId, args.jobId] as const,
    [args.organizationId, args.jobId],
  );

  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const result = await getStorageImportJob({
        organizationId: asOrganizationId(args.organizationId),
        jobId: args.jobId ?? "",
      });
      if (!result.success) {
        throw new Error(result.error);
      }
      return result.data;
    },
    enabled:
      args.open &&
      args.step === "progress" &&
      Boolean(args.jobId) &&
      !terminal &&
      !pollStalled,
    refetchInterval: (q) => (q.state.fetchFailureCount >= 5 ? false : 2000),
    retry: false,
  });

  // Count consecutive failures (error identity changes per failed fetch);
  // success resets the streak, stall toasts once per stall episode.
  React.useEffect(() => {
    if (query.data) {
      failuresRef.current = 0;
      lastErrorRef.current = null;
    }
    if (!query.error || lastErrorRef.current === query.error) return;
    lastErrorRef.current = query.error;
    failuresRef.current += 1;
    if (
      failuresRef.current >= 5 &&
      args.jobId &&
      pollStalledFor !== args.jobId
    ) {
      setPollStalledFor(args.jobId);
      onPollErrorRef.current();
    }
  }, [query.error, query.data, args.jobId, pollStalledFor]);

  // Deliver fresh job snapshots; the id guard stops a cached previous job
  // from resurrecting after the parent reset it to null.
  React.useEffect(() => {
    if (query.data && query.data.id === args.jobId) {
      onJobRef.current(query.data);
    }
  }, [query.data, args.jobId]);

  return {
    pollStalled,
    retryPoll: React.useCallback(() => {
      failuresRef.current = 0;
      lastErrorRef.current = null;
      setPollStalledFor(null);
      void queryClient.refetchQueries({ queryKey });
    }, [queryClient, queryKey]),
    invalidatePoll: React.useCallback(() => {
      void queryClient.cancelQueries({ queryKey });
      queryClient.removeQueries({ queryKey });
    }, [queryClient, queryKey]),
  };
}

export type ListedFolder = { key: string; name: string };
export type ListedFile = {
  key: string;
  name: string;
  size: number;
  lastModified: string | null;
  imported: boolean;
};
export type ListedPage = {
  prefix: string;
  folders: ListedFolder[];
  files: ListedFile[];
  nextToken: string | null;
};

/** Prefix listing with session cache + generation fencing (superseded
 * loads drop their results). Owns prefix/cache refs the reset path clears. */
export function useImportListLoader(args: {
  organizationId: string;
  onListError: (error: string | undefined) => void;
  setNextToken: React.Dispatch<React.SetStateAction<string | null>>;
  setFolders: React.Dispatch<React.SetStateAction<ListedFolder[]>>;
  setFiles: React.Dispatch<React.SetStateAction<ListedFile[]>>;
  setListReady: (value: boolean) => void;
  setLoading: (value: boolean) => void;
}) {
  const {
    organizationId,
    onListError,
    setNextToken,
    setFolders,
    setFiles,
    setListReady,
    setLoading,
  } = args;
  const prefixRef = React.useRef("");
  const loadGenRef = React.useRef(0);
  const listCacheRef = React.useRef(new Map<string, ListedPage>());

  const applyPage = React.useCallback(
    (page: ListedPage, append: boolean) => {
      prefixRef.current = page.prefix;
      setNextToken(page.nextToken);
      setFolders((current) =>
        append ? [...current, ...page.folders] : page.folders,
      );
      setFiles((current) =>
        append ? [...current, ...page.files] : page.files,
      );
      setListReady(true);
    },
    [setNextToken, setFolders, setFiles, setListReady],
  );

  const load = React.useCallback(
    async (nextPrefix: string, token?: string | null, append = false) => {
      const gen = ++loadGenRef.current;
      const key = cacheKey(nextPrefix, append ? token : null);

      if (!append) {
        const cached = listCacheRef.current.get(key);
        if (cached) {
          // Already listed this session - render from cache, no server round-trip
          // (bucket contents are effectively immutable while browsing).
          applyPage(cached, false);
          setLoading(false);
          return;
        }
        setListReady(false);
        setFolders([]);
        setFiles([]);
        setNextToken(null);
      }

      setLoading(true);
      try {
        const result = await listStorageImportPrefix({
          organizationId: asOrganizationId(organizationId),
          prefix: nextPrefix || undefined,
          continuationToken: token || undefined,
        });
        if (gen !== loadGenRef.current) return;
        if (!result.success) {
          onListError(result.error);
          setListReady(true);
          return;
        }

        const page: ListedPage = {
          prefix: result.data.prefix,
          folders: result.data.folders,
          files: result.data.files,
          nextToken: result.data.nextToken,
        };

        if (!append) {
          listCacheRef.current.set(cacheKey(nextPrefix), page);
        }

        applyPage(page, append);
      } finally {
        if (gen === loadGenRef.current) setLoading(false);
      }
    },
    [
      applyPage,
      organizationId,
      onListError,
      setFolders,
      setFiles,
      setListReady,
      setLoading,
      setNextToken,
    ],
  );

  return { load, prefixRef, listCacheRef };
}
