"use client";

import { useMemo } from "react";

import type { ContentFilter } from "@/lib/constants";

import { useTabActionsOptional } from "../../components/workbench/TabsProvider";

interface WorkbenchTabsContext {
  activeFilter?: ContentFilter | undefined;
  dataroomId?: string | undefined;
  space?: "library" | "personal" | undefined;
}

interface TrashSelection {
  documents?: Array<{ id: string }> | undefined;
  folders?: Array<{ id: string }> | undefined;
}

/** Renames route by target identity, not href: a mismatched href used to make renames no-op. */
export function useWorkbenchTabs({
  activeFilter = "organization",
  dataroomId,
  space = "library",
}: WorkbenchTabsContext) {
  const actions = useTabActionsOptional();

  return useMemo(() => {
    return {
      closeTrashSelection(selection: TrashSelection) {
        const documentIds = selection.documents?.map((doc) => doc.id);
        const folderIds = selection.folders?.map((folder) => folder.id);

        if (!documentIds?.length && !folderIds?.length) return;

        actions?.closeTabsForTrashedItems({ documentIds, folderIds });
      },

      renameDocument(documentId: string, newName: string) {
        actions?.renameTarget(
          {
            kind: "document",
            documentId,
            ...(dataroomId ? { dataroomId } : {}),
          },
          newName,
        );
      },

      renameFolder(folderId: string, newName: string) {
        actions?.renameTarget(
          dataroomId
            ? { kind: "dataroom-folder", folderId, dataroomId }
            : space === "personal"
              ? { kind: "personal-folder", folderId }
              : { kind: "org-folder", folderId, contentFilter: activeFilter },
          newName,
        );
      },
    };
  }, [actions, activeFilter, dataroomId, space]);
}
