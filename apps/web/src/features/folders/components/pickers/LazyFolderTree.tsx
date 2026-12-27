"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  isDataroomScope,
  isPersonalScope,
  type ContentScope,
} from "@/features/content";
import type { TreeFolder, TreeRoot } from "@/features/content/server";
import {
  FOLDER_PICKER_SHELL_CLASS,
  FolderPickerEmptyState,
  FolderPickerTreeRootRow,
  FolderPickerTreeRow,
} from "@/features/folders/components/pickers/FolderPickerTreeRows";
import { FolderTreeSkeleton } from "@/features/folders/components/pickers/FolderTreeSkeleton";
import { fetcherSchema } from "@/lib/fetcher";
import { treeRootResponseSchema } from "@/lib/query/folderTreeSchema";
import { apiQueryOptions } from "@/lib/query/options";
import {
  apiOrgFolderChildrenUrl,
  apiOrgTreeRootUrl,
  apiPersonalChildrenUrl,
  apiPersonalTreeRootUrl,
  apiRoomFolderChildrenUrl,
  apiRoomTreeRootUrl,
} from "@/lib/utils/routes/apiRoutes";

/** Module-level: stable identity while pending. */
const EMPTY_FOLDERS: TreeFolder[] = [];

function useLazyRoot(scope: ContentScope, excludeFolderIds?: string[]) {
  const organizationSlug = scope.organizationSlug;
  const organizationId = scope.organizationId;
  const isRoom = isDataroomScope(scope);
  const isPersonal = isPersonalScope(scope);
  const dataroomId = isRoom ? scope.dataroomId : undefined;
  const activeFilter = !isRoom ? scope.activeFilter : undefined;
  const excludeKey = (excludeFolderIds ?? []).join(",");
  const url = useMemo(() => {
    const excluded = excludeKey ? excludeKey.split(",") : undefined;
    if (isRoom && dataroomId) {
      return apiRoomTreeRootUrl(
        organizationSlug,
        dataroomId,
        false,
        undefined,
        excluded,
      );
    }
    if (isPersonal) {
      return apiPersonalTreeRootUrl(activeFilter ?? "organization", excluded);
    }
    return apiOrgTreeRootUrl(
      organizationSlug,
      activeFilter ?? "organization",
      undefined,
      excluded,
    );
  }, [
    isRoom,
    isPersonal,
    dataroomId,
    activeFilter,
    organizationSlug,
    excludeKey,
  ]);

  const key = orgDataKey(url, organizationSlug, organizationId);
  const { data, isPending, error } = useQuery({
    ...apiQueryOptions<TreeRoot>(key, "lazy-folder-tree:root", (url, init) =>
      fetcherSchema(url, treeRootResponseSchema, init),
    ),
  });
  return { folders: data?.folders ?? EMPTY_FOLDERS, isPending, error };
}

interface LazyFolderTreeProps {
  scope: ContentScope;
  selectedFolderId: string | null;
  onSelectFolder: (id: string | null) => void;
  excludeFolderIds?: string[] | undefined;
  rootLabel?: string | undefined;
  onCreateFolderRequest?: (() => void) | undefined;
  expandFolderId?: string | null | undefined;
  expandSignal?: number | undefined;
}

export function LazyFolderTree({
  scope,
  selectedFolderId,
  onSelectFolder,
  excludeFolderIds = [],
  rootLabel,
  onCreateFolderRequest,
  expandFolderId = null,
  expandSignal = 0,
}: LazyFolderTreeProps) {
  const { t } = useLingui();
  const organizationSlug = scope.organizationSlug;
  const organizationId = scope.organizationId;
  const isRoom = isDataroomScope(scope);
  const isPersonal = isPersonalScope(scope);
  const dataroomId = isRoom ? scope.dataroomId : undefined;
  const activeFilter = !isRoom ? scope.activeFilter : undefined;
  const queryClient = useQueryClient();
  const excludeKey = excludeFolderIds.join(",");

  const {
    folders: rootFolders,
    isPending,
    error,
  } = useLazyRoot(scope, excludeFolderIds);

  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [childrenCache, setChildrenCache] = useState<Map<string, TreeFolder[]>>(
    new Map(),
  );
  const [loadingChildren, setLoadingChildren] = useState<Set<string>>(
    new Set(),
  );

  const fetchChildren = useCallback(
    async (folderId: string): Promise<TreeFolder[]> => {
      const excluded = excludeKey ? excludeKey.split(",") : undefined;
      const url =
        isRoom && dataroomId
          ? apiRoomFolderChildrenUrl(
              organizationSlug,
              dataroomId,
              folderId,
              false,
              undefined,
              excluded,
            )
          : isPersonal
            ? apiPersonalChildrenUrl(
                activeFilter ?? "organization",
                folderId,
                undefined,
                excluded,
              )
            : apiOrgFolderChildrenUrl(
                organizationSlug,
                activeFilter ?? "organization",
                folderId,
                undefined,
                excluded,
              );
      const key = orgDataKey(url, organizationSlug, organizationId);
      if (!key) return [];
      const res = await queryClient.query({
        ...apiQueryOptions<TreeRoot>(
          key,
          "lazy-folder-tree:children",
          (url, init) => fetcherSchema(url, treeRootResponseSchema, init),
        ),
      });
      return res.folders;
    },
    [
      isRoom,
      isPersonal,
      dataroomId,
      activeFilter,
      organizationSlug,
      organizationId,
      queryClient,
      excludeKey,
    ],
  );

  const markLoadingChild = useCallback((folderId: string, loading: boolean) => {
    setLoadingChildren((prev) => {
      const next = new Set(prev);
      if (loading) {
        next.add(folderId);
      } else {
        next.delete(folderId);
      }
      return next;
    });
  }, []);

  const toggle = useCallback(
    async (folderId: string) => {
      const currentlyExpanded = expanded.has(folderId);
      if (currentlyExpanded) {
        setExpanded((prev) => {
          const next = new Set(prev);
          next.delete(folderId);
          return next;
        });
        return;
      }
      // Already fetched: expanding is a pure UI toggle. Only an explicit
      // reveal or a scope change refetches.
      const cached = childrenCache.get(folderId);
      if (cached) {
        if (cached.length > 0) {
          setExpanded((prev) => new Set([...prev, folderId]));
        }
        return;
      }
      markLoadingChild(folderId, true);
      try {
        const childFolders = await fetchChildren(folderId);
        setChildrenCache((prev) => {
          const next = new Map(prev);
          next.set(folderId, childFolders);
          return next;
        });
        if (childFolders.length > 0) {
          setExpanded((prev) => new Set([...prev, folderId]));
        }
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : t`Couldn't load folders`,
        );
      } finally {
        markLoadingChild(folderId, false);
      }
    },
    [childrenCache, expanded, fetchChildren, markLoadingChild, t],
  );

  // Reveal under `expandFolderId`: refetch its children and expand it.
  // Root-level creations need no reveal (invalidated root query suffices).
  const revealKey = expandFolderId ? `${expandFolderId}:${expandSignal}` : null;
  useEffect(() => {
    if (!revealKey || !expandFolderId) return;
    let cancelled = false;
    markLoadingChild(expandFolderId, true);
    void fetchChildren(expandFolderId)
      .then((childFolders) => {
        if (cancelled) return;
        setChildrenCache((prev) => {
          const next = new Map(prev);
          next.set(expandFolderId, childFolders);
          return next;
        });
        setExpanded((prev) => new Set([...prev, expandFolderId]));
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        toast.error(
          error instanceof Error ? error.message : t`Couldn't load folders`,
        );
      })
      .finally(() => {
        if (!cancelled) markLoadingChild(expandFolderId, false);
      });
    return () => {
      cancelled = true;
    };
  }, [expandFolderId, fetchChildren, markLoadingChild, revealKey, t]);

  const scopeKey = `${organizationSlug}|${organizationId}|${isPersonal}|${dataroomId ?? ""}|${String(
    activeFilter ?? "organization",
  )}|${excludeKey}`;
  const [prevScopeKey, setPrevScopeKey] = useState(scopeKey);
  if (scopeKey !== prevScopeKey) {
    setPrevScopeKey(scopeKey);
    setChildrenCache(new Map());
    setExpanded(new Set());
  }

  const renderFolder = (folder: TreeFolder, depth: number = 0) => {
    const isExpanded = expanded.has(folder.id);
    const isSelected = selectedFolderId === folder.id;
    const isExcluded = excludeFolderIds.includes(folder.id);
    const childFolders = childrenCache.get(folder.id) ?? [];
    const isLoading = loadingChildren.has(folder.id);
    const canExpand = folder.hasChildren || childFolders.length > 0;

    return (
      <div key={folder.id}>
        <FolderPickerTreeRow
          name={folder.name}
          depth={depth}
          selected={isSelected}
          excluded={isExcluded}
          expanded={isExpanded}
          canExpand={canExpand}
          loading={isLoading}
          onToggleExpand={() => {
            void toggle(folder.id);
          }}
          onSelect={(nextSelected) => {
            if (!isExcluded) {
              onSelectFolder(nextSelected ? folder.id : null);
            }
          }}
        />
        {isExpanded && childFolders.length > 0 ? (
          <div>
            {childFolders.map((child) => renderFolder(child, depth + 1))}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className={FOLDER_PICKER_SHELL_CLASS}>
      <FolderPickerTreeRootRow
        selected={selectedFolderId === null}
        label={
          rootLabel ??
          (isRoom
            ? t`Dataroom root`
            : isPersonal
              ? t`Personal Documents`
              : t`Root (No folder)`)
        }
        onSelectRoot={() => onSelectFolder(null)}
      />
      {isPending ? <FolderTreeSkeleton showRoot={false} embedded /> : null}
      {!isPending ? rootFolders.map((folder) => renderFolder(folder)) : null}
      {!isPending && rootFolders.length === 0 && !error ? (
        onCreateFolderRequest ? (
          <FolderPickerEmptyState onCreateFolder={onCreateFolderRequest} />
        ) : (
          <div className="text-muted-foreground px-2 py-1 text-xs">
            <Trans>No folders</Trans>
          </div>
        )
      ) : null}
      {!isPending && error ? (
        <div className="text-destructive px-2 py-1 text-xs">
          <Trans>Couldn&apos;t load folders</Trans>
        </div>
      ) : null}
    </div>
  );
}
