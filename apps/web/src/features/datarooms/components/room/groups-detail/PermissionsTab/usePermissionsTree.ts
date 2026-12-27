"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";
import { useDebounce } from "use-debounce";

import {
  applyPermissionUpdate,
  buildTree,
  collectPermissionChanges,
  findItemAndParents,
  togglesToPerms,
  useGroupActions,
  useGroupPermissions,
} from "@/features/sharing";
import { toggleSetValue } from "@/lib/utils/toggleSetValue";

import type { FileOrFolder, ItemPermission, PermissionUpdate } from "./types";

export function usePermissionsTree({
  groupId,
  organizationSlug,
  organizationId,
  readOnly = false,
}: {
  groupId: string;
  organizationSlug: string;
  organizationId: string;
  readOnly?: boolean | undefined;
}) {
  const { t } = useLingui();
  const { folders, documents, isPending } = useGroupPermissions({
    organizationSlug,
    organizationId,
    groupId,
  });
  const { savePermissions } = useGroupActions({
    organizationSlug,
    organizationId,
  });

  const [dataOverride, setDataOverride] = useState<FileOrFolder[] | null>(null);
  const [pendingChanges, setPendingChanges] = useState<ItemPermission>({});
  const [debouncedPendingChanges] = useDebounce(pendingChanges, 2000);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set(),
  );
  const dataRef = useRef<FileOrFolder[]>([]);

  // API returns defaults (view=true, download=false) for items without stored permissions
  const permissionsMap = useMemo(() => {
    const map = new Map<string, { canView: boolean; canDownload: boolean }>();
    [...folders, ...documents].forEach((item) => {
      map.set(item.id, {
        canView: item.canView,
        canDownload: item.canDownload,
      });
    });
    return map;
  }, [folders, documents]);

  const treeNodes = useMemo(() => {
    if (isPending) return null;
    return buildTree(folders, documents, (id) => permissionsMap.get(id), null);
  }, [folders, documents, isPending, permissionsMap]);

  const data = dataOverride ?? treeNodes;
  useEffect(() => {
    if (data) dataRef.current = data;
  }, [data]);

  const pendingChangesRef = useRef(pendingChanges);
  useEffect(() => {
    pendingChangesRef.current = pendingChanges;
  }, [pendingChanges]);

  const groupIdRef = useRef(groupId);
  useEffect(() => {
    groupIdRef.current = groupId;
  }, [groupId]);

  const [prevGroupId, setPrevGroupId] = useState(groupId);
  if (prevGroupId !== groupId) {
    setPrevGroupId(groupId);
    setPendingChanges({});
    setDataOverride(null);
  }
  // Once edits are saved (pending cleared), the server tree wins again.
  if (Object.keys(pendingChanges).length === 0 && dataOverride !== null) {
    setDataOverride(null);
  }

  const toggleFolder = useCallback((folderId: string) => {
    setExpandedFolders((prev) => {
      return toggleSetValue(prev, folderId);
    });
  }, []);

  const updatePermissions = useCallback(
    (id: string, newPermissions: string[]) => {
      if (readOnly) return;

      const current = dataRef.current;

      const result = findItemAndParents(current, id);
      if (!result) return;

      const { item, parents } = result;

      const flags = togglesToPerms(newPermissions, item.permissions.download);
      const updatedPermissions = {
        view: flags.canView,
        download: flags.canDownload,
      };

      const nextTree = applyPermissionUpdate(
        current,
        id,
        parents,
        updatedPermissions,
      );
      dataRef.current = nextTree;
      setDataOverride(nextTree);

      setPendingChanges((prev) => ({
        ...prev,
        ...collectPermissionChanges(
          nextTree,
          item,
          parents,
          updatedPermissions,
        ),
      }));
    },
    [readOnly],
  );

  const saveChainRef = useRef<Promise<unknown>>(Promise.resolve());

  const saveChanges = useCallback(
    (changes: typeof pendingChanges) => {
      const run = async () => {
        const permissionsToUpdate: PermissionUpdate[] = [];

        Object.entries(changes).forEach(
          ([itemId, perm]: [string, ItemPermission[string]]) => {
            if (perm.itemType === "folder") {
              permissionsToUpdate.push({
                folderId: itemId,
                canView: perm.view,
                canDownload: perm.download,
              });
            } else {
              permissionsToUpdate.push({
                documentId: itemId,
                canView: perm.view,
                canDownload: perm.download,
              });
            }
          },
        );

        const result = await savePermissions({
          groupId,
          permissions: permissionsToUpdate,
        });

        if (result.success) {
          if (groupIdRef.current === groupId) {
            setPendingChanges((prev) => {
              let deleted = false;
              const next = { ...prev };
              for (const [itemId, submitted] of Object.entries(changes)) {
                const current = next[itemId];
                if (
                  current &&
                  current.view === submitted.view &&
                  current.download === submitted.download &&
                  current.itemType === submitted.itemType
                ) {
                  delete next[itemId];
                  deleted = true;
                }
              }
              return deleted ? next : prev;
            });
          }
          return result;
        }
        throw new Error(result.error || t`Failed to save permissions`);
      };

      const chained = saveChainRef.current.then(run, run);
      saveChainRef.current = chained.then(
        () => undefined,
        () => undefined,
      );

      toast.promise(chained, {
        id: "group-permissions-save",
        loading: t`Updating permissions...`,
        success: t`Permissions updated successfully`,
        error: (error) => {
          console.error("Error saving permissions:", error);
          return error instanceof Error
            ? error.message
            : t`Failed to update permissions. Please try again.`;
        },
      });
    },
    [groupId, savePermissions, t],
  );

  useEffect(() => {
    const current = pendingChangesRef.current;
    const stillPending: typeof debouncedPendingChanges = {};
    for (const [itemId, perm] of Object.entries(debouncedPendingChanges)) {
      const cur = current[itemId];
      if (
        cur &&
        cur.view === perm.view &&
        cur.download === perm.download &&
        cur.itemType === perm.itemType
      ) {
        stillPending[itemId] = perm;
      }
    }
    if (Object.keys(stillPending).length > 0) {
      void saveChanges(stillPending);
    }
  }, [debouncedPendingChanges, saveChanges]);

  const saveChangesRef = useRef(saveChanges);
  useEffect(() => {
    saveChangesRef.current = saveChanges;
  }, [saveChanges]);

  useEffect(() => {
    return () => {
      const pending = pendingChangesRef.current;
      if (Object.keys(pending).length > 0) {
        saveChangesRef.current(pending);
      }
    };
  }, []);

  return {
    data,
    isPending,
    expandedFolders,
    pendingChanges,
    toggleFolder,
    updatePermissions,
  };
}
