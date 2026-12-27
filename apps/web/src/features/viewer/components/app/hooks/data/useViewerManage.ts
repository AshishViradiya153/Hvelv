"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  fetchMyUploads,
  manageCapabilities,
  normalizeManagePerms,
  VIEWER_UPLOADS_PER_PAGE,
  type ManagePerm,
  type MyUploadRow,
  type MyUploadsQuery,
  type UpdateMode,
  type ViewerFolderRow,
} from "@/features/sharing";
import { invalidateKey } from "@/lib/query/invalidation";

const EMPTY_UPLOADS: MyUploadRow[] = [];
const EMPTY_FOLDERS: ViewerFolderRow[] = [];

function myUploadsKey(linkId: string, viewerId: string, query: MyUploadsQuery) {
  return [
    `fr-my-uploads:${linkId}:${viewerId}`,
    query.page ?? 1,
    query.perPage ?? VIEWER_UPLOADS_PER_PAGE,
    (query.q ?? "").trim(),
    query.sort ?? "recent",
    query.dir ?? "",
    query.parentId ?? "",
  ] as const;
}

type FetchError = Error & {
  code?: string | undefined;
  forbidden?: boolean | undefined;
};

export function useViewerManage(options: {
  linkId: string;
  initialPermissions: readonly string[] | null | undefined;
  uploadEnabled: boolean;
  query?: MyUploadsQuery | undefined;
  viewerId?: string | null | undefined;
}) {
  const { linkId, initialPermissions, uploadEnabled, query } = options;
  const viewerId = options.viewerId?.trim() ?? "";
  const { t } = useLingui();

  const listQuery = useMemo(
    () => ({
      page: query?.page ?? 1,
      perPage: query?.perPage ?? VIEWER_UPLOADS_PER_PAGE,
      q: (query?.q ?? "").trim(),
      sort: query?.sort ?? "recent",
      dir: query?.dir,
      parentId: query?.parentId,
    }),
    [
      query?.page,
      query?.perPage,
      query?.q,
      query?.sort,
      query?.dir,
      query?.parentId,
    ],
  );

  const list = useQuery({
    queryKey: myUploadsKey(linkId, viewerId, listQuery),
    queryFn: async ({ signal }) => {
      const result = await fetchMyUploads(linkId, listQuery, { signal });
      if (!result.ok) {
        const error: FetchError = Object.assign(new Error("my-uploads"), {
          code: result.code,
          forbidden: result.forbidden,
        });
        throw error;
      }
      return result.data;
    },
    enabled: uploadEnabled,
    // Keep the previous page only within this link/viewer's upload list.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[0] === `fr-my-uploads:${linkId}:${viewerId}`
        ? previous
        : undefined,
    refetchOnWindowFocus: false,
    retry: false,
  });

  // Server-owned: derive from latest fetch, falling back to bootstrap snapshot.
  const initialPermissionsKey = (initialPermissions ?? []).join(",");
  const initialNormalized = useMemo(
    () =>
      normalizeManagePerms(initialPermissionsKey.split(",").filter(Boolean)),
    [initialPermissionsKey],
  );
  const permissions: readonly ManagePerm[] = list.data
    ? normalizeManagePerms(list.data.permissions)
    : initialNormalized;

  const listError: FetchError | null = list.error;
  useEffect(() => {
    if (!listError) return;
    if (listError.code === "gone") {
      toast.error(t`This link has expired.`);
    } else if (listError.code === "rate_limit_exceeded") {
      toast.error(t`Too many requests. Wait a moment and try again.`);
    } else if (!listError.forbidden) {
      toast.error(t`Couldn't refresh your uploads. Try again.`);
    }
  }, [listError, t]);

  const [replaceDocumentId, setReplaceDocumentId] = useState<string | null>(
    null,
  );
  const [replaceName, setReplaceName] = useState<string | null>(null);
  const [updateMode, setUpdateMode] = useState<UpdateMode | null>(null);

  const replaceDocumentIdRef = useRef<string | null>(null);
  const updateModeRef = useRef<UpdateMode | null>(null);
  const replaceBusyRef = useRef<string | null>(null);

  useEffect(() => {
    replaceDocumentIdRef.current = replaceDocumentId;
    updateModeRef.current = updateMode;
  }, [replaceDocumentId, updateMode]);

  const capabilities = manageCapabilities(permissions);

  const clearUpdateTarget = useCallback(() => {
    setReplaceDocumentId(null);
    setReplaceName(null);
    setUpdateMode(null);
  }, []);

  // Revoke live via the adjust-during-render pattern: capability loss or
  // a forbidden error abandons the in-flight target before paint.
  const capabilitiesKey = `${capabilities.canReplace}|${capabilities.canVersion}`;
  const [prevCapabilitiesKey, setPrevCapabilitiesKey] =
    useState(capabilitiesKey);
  if (prevCapabilitiesKey !== capabilitiesKey) {
    setPrevCapabilitiesKey(capabilitiesKey);
    if (
      (updateMode === "replace" && !capabilities.canReplace) ||
      (updateMode === "version" && !capabilities.canVersion)
    ) {
      clearUpdateTarget();
    }
  }
  useLayoutEffect(() => {
    if (
      (updateMode === "replace" && !capabilities.canReplace) ||
      (updateMode === "version" && !capabilities.canVersion)
    ) {
      replaceBusyRef.current = null;
    }
    // Runs when the capability key changes (the render block above).
  }, [
    capabilitiesKey,
    updateMode,
    capabilities.canReplace,
    capabilities.canVersion,
  ]);

  const listErrorForbidden = Boolean(listError?.forbidden);
  const [prevListErrorForbidden, setPrevListErrorForbidden] =
    useState(listErrorForbidden);
  if (listErrorForbidden !== prevListErrorForbidden) {
    setPrevListErrorForbidden(listErrorForbidden);
    if (listErrorForbidden) {
      clearUpdateTarget();
    }
  }
  useLayoutEffect(() => {
    if (listErrorForbidden) {
      replaceBusyRef.current = null;
    }
  }, [listErrorForbidden]);

  const myUploadsPrefix = `fr-my-uploads:${linkId}:${viewerId}`;

  const refreshMyUploads = useCallback(async () => {
    // Prefix match on purpose: paged variants share the prefix.
    await invalidateKey(myUploadsPrefix);
  }, [myUploadsPrefix]);

  const startUpdate = useCallback(
    (updateMode: UpdateMode, documentId: string, name: string): boolean => {
      const allowed =
        updateMode === "replace"
          ? capabilities.canReplace
          : capabilities.canVersion;
      if (!allowed || !uploadEnabled) return false;
      setReplaceDocumentId(documentId);
      setReplaceName(name);
      setUpdateMode(updateMode);
      return true;
    },
    [capabilities.canReplace, capabilities.canVersion, uploadEnabled],
  );

  const startReplace = useCallback(
    (documentId: string, name: string) =>
      startUpdate("replace", documentId, name),
    [startUpdate],
  );

  const startVersion = useCallback(
    (documentId: string, name: string) =>
      startUpdate("version", documentId, name),
    [startUpdate],
  );

  const folders = list.data?.folders ?? EMPTY_FOLDERS;
  const uploads = list.data?.uploads ?? EMPTY_UPLOADS;
  const quota = list.data?.quota ?? null;

  return {
    canReplace: capabilities.canReplace,
    canVersion: capabilities.canVersion,
    canDelete: capabilities.canDelete,
    uploads,
    quota,
    pageFolders: folders,
    pageCount: list.data?.pageCount ?? 1,
    loading: uploadEnabled && list.isFetching,
    isPending: uploadEnabled && list.isPending,
    error: list.error,
    refetch: list.refetch,
    refreshMyUploads,
    replaceDocumentId,
    replaceName,
    updateMode,
    replaceDocumentIdRef,
    updateModeRef,
    replaceBusyRef,
    clearUpdateTarget,
    startReplace,
    startVersion,
  };
}
