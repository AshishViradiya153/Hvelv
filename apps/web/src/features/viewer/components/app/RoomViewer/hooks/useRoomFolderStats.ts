import * as React from "react";

import type { DataroomPreview } from "@/features/datarooms/server";

export interface FolderStats {
  recursiveFolderCounts: Map<string, number>;
  recursiveDocumentCounts: Map<string, number>;
  lastUpdated: Map<string, Date>;
}

/** Folder totals from payload `subtreeCounts`; root totals walk the visible tree. */
export function useRoomFolderStats(
  previewData: DataroomPreview | null,
): FolderStats {
  return React.useMemo(() => {
    if (!previewData) {
      return {
        recursiveFolderCounts: new Map<string, number>(),
        recursiveDocumentCounts: new Map<string, number>(),
        lastUpdated: new Map<string, Date>(),
      };
    }

    const recursiveFolderCounts = new Map<string, number>();
    const recursiveDocumentCounts = new Map<string, number>();
    const lastUpdated = new Map<string, Date>();

    for (const folder of previewData.folders) {
      recursiveFolderCounts.set(folder.id, folder.subtreeCounts.folders);
      recursiveDocumentCounts.set(folder.id, folder.subtreeCounts.documents);
    }

    const maxDate = (a: Date, b: Date) => (a > b ? a : b);

    const calcLastUpdated = (folderId: string | null): Date => {
      const folderKey = folderId || "root";
      const cached = lastUpdated.get(folderKey);
      if (cached) return cached;

      let maxUpdatedAt = folderId
        ? new Date(
            previewData.folders.find((f) => f.id === folderId)?.updatedAt ||
              previewData.folders.find((f) => f.id === folderId)?.createdAt ||
              new Date(0),
          )
        : new Date(0);

      const childFolders = folderId
        ? previewData.folderTree.children[folderId] || []
        : previewData.folderTree.root;

      for (const childFolder of childFolders) {
        const folderUpdatedAt = new Date(childFolder.updatedAt);
        maxUpdatedAt = maxDate(maxUpdatedAt, folderUpdatedAt);
        maxUpdatedAt = maxDate(maxUpdatedAt, calcLastUpdated(childFolder.id));
      }

      const folderDocuments = previewData.documentsByFolder[folderKey] || [];
      for (const doc of folderDocuments) {
        const docUpdatedAt =
          doc.document.versions[0]?.updatedAt || doc.createdAt;
        maxUpdatedAt = maxDate(maxUpdatedAt, new Date(docUpdatedAt));
      }

      lastUpdated.set(folderKey, maxUpdatedAt);
      return maxUpdatedAt;
    };

    // Recursive counts overlap, so root totals need their own walk of the
    // permission-visible tree.
    let rootFolders = 0;
    let rootDocuments = 0;
    const walkRoot = (folderId: string | null) => {
      const childFolders = folderId
        ? previewData.folderTree.children[folderId] || []
        : previewData.folderTree.root;
      for (const child of childFolders) {
        rootFolders += 1;
        walkRoot(child.id);
      }
      const docs = previewData.documentsByFolder[folderId || "root"] || [];
      rootDocuments += docs.length;
    };
    walkRoot(null);
    recursiveFolderCounts.set("root", rootFolders);
    recursiveDocumentCounts.set("root", rootDocuments);

    for (const folder of previewData.folders) {
      calcLastUpdated(folder.id);
    }
    calcLastUpdated(null);

    return {
      recursiveFolderCounts,
      recursiveDocumentCounts,
      lastUpdated,
    };
  }, [previewData]);
}
