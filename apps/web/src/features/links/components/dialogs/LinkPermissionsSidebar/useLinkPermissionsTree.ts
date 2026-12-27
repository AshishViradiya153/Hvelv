"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";

import {
  applyPermissionUpdate,
  buildTree,
  collectPermissionChanges,
  findItemAndParents,
  togglesToPerms,
  type DocumentWithPermission,
  type FolderWithPermission,
} from "@/features/sharing";

import type { FileOrFolder, ItemPermission } from "./types";

interface LinkPermissionsTreeArgs {
  folders: FolderWithPermission[];
  documents: DocumentWithPermission[];
  isPending: boolean;
  initialFocusSection?: "newFiles" | undefined;
  onPendingChangesChange?: ((hasPendingChanges: boolean) => void) | undefined;
}

export function useLinkPermissionsTree({
  folders,
  documents,
  isPending,
  initialFocusSection,
  onPendingChangesChange,
}: LinkPermissionsTreeArgs) {
  const [data, setData] = useState<FileOrFolder[] | null>(null);
  const [pendingChanges, setPendingChanges] = useState<ItemPermission>({});

  const pendingChangeCount = Object.keys(pendingChanges).length;
  const hasPendingChanges = pendingChangeCount > 0;

  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set(),
  );
  const [treeViewOverride, setTreeViewOverride] = useState<
    "derive" | "tree" | "default"
  >("derive");
  const dataRef = useRef<FileOrFolder[]>([]);

  const hasExplicitPermissions = useMemo(
    () =>
      folders.some((folder) => folder.hasPermission) ||
      documents.some((doc) => doc.hasPermission),
    [folders, documents],
  );

  const derivedShowTree =
    !isPending && hasExplicitPermissions && initialFocusSection !== "newFiles";

  const showTreeView =
    treeViewOverride === "tree"
      ? true
      : treeViewOverride === "default"
        ? false
        : derivedShowTree;

  const hasDownloadPermissions = useMemo(() => {
    return (
      folders.some((folder) => folder.canDownload) ||
      documents.some((doc) => doc.canDownload)
    );
  }, [folders, documents]);

  // API returns defaults (view=true, download=false) for items without stored permissions
  const permissionsById = useMemo(() => {
    const map = new Map<string, { canView: boolean; canDownload: boolean }>();

    folders.forEach((folder) => {
      map.set(folder.id, {
        canView: folder.canView,
        canDownload: folder.canDownload,
      });
    });

    documents.forEach((doc) => {
      map.set(doc.id, {
        canView: doc.canView,
        canDownload: doc.canDownload,
      });
    });

    return map;
  }, [folders, documents]);

  const treeNodes = useMemo(() => {
    if (isPending) return null;
    return buildTree(folders, documents, (id) => permissionsById.get(id), null);
  }, [folders, documents, isPending, permissionsById]);

  const [prevTreeData, setPrevTreeData] = useState<FileOrFolder[] | null>(null);
  const [prevPendingCount, setPrevPendingCount] = useState(
    Object.keys(pendingChanges).length,
  );
  const pendingCount = Object.keys(pendingChanges).length;
  if (treeNodes !== prevTreeData) {
    setPrevTreeData(treeNodes);
    if (treeNodes !== null && pendingCount === 0) {
      setData(treeNodes);
    }
  }
  if (prevPendingCount !== pendingCount) {
    setPrevPendingCount(pendingCount);
    if (prevPendingCount > 0 && pendingCount === 0 && treeNodes !== null) {
      setData(treeNodes);
    }
  }

  useLayoutEffect(() => {
    if (data) dataRef.current = data;
  }, [data]);

  const toggleFolder = (folderId: string) => {
    const newExpanded = new Set(expandedFolders);
    if (newExpanded.has(folderId)) {
      newExpanded.delete(folderId);
    } else {
      newExpanded.add(folderId);
    }
    setExpandedFolders(newExpanded);
  };

  function updatePermissions(id: string, newPermissions: string[]) {
    const current = dataRef.current;
    const result = findItemAndParents(current, id);
    if (!result) return;

    const { item, parents } = result;

    const derived = togglesToPerms(newPermissions, item.permissions.download);
    const updatedPermissions = {
      view: derived.canView,
      download: derived.canDownload,
      partialView: false,
      partialDownload: false,
    };

    const nextTree = applyPermissionUpdate(
      current,
      id,
      parents,
      updatedPermissions,
    );
    dataRef.current = nextTree;
    setData(nextTree);

    setPendingChanges((prev) => ({
      ...prev,
      ...collectPermissionChanges(nextTree, item, parents, updatedPermissions),
    }));
    onPendingChangesChange?.(true);
  }

  return {
    data,
    pendingChanges,
    pendingChangeCount,
    hasPendingChanges,
    setPendingChanges,
    expandedFolders,
    showTreeView,
    dataRef,
    hasDownloadPermissions,
    toggleFolder,
    updatePermissions,
    setTreeViewOverride,
  };
}
