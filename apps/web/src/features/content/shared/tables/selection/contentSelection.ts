import type {
  ContentNodeDocumentRow,
  ContentNodeFolderRow,
  ContentNodeRow,
  ContentNodeSectionRow,
} from "@/features/content/server/queries/shared/contentNodes";

export type ContentTableSelection = {
  documents: Array<{ id: string; name: string; nodeId: string }>;
  folders: Array<{
    id: string;
    name: string;
    nodeId: string;
    documentsCount?: number | undefined;
    foldersCount?: number | undefined;
  }>;
  /** Headers: move/destroy only (no trash/tags/room). */
  sections: Array<{ id: string; name: string; nodeId: string }>;
};

/** Docs whose All-Documents visibility can toggle: room-linked in the library, every doc in a room. */
export function libraryVisibleDocs(
  rows: ContentNodeRow[],
  isDataroom: boolean,
): ContentNodeDocumentRow[] {
  return rows.filter(
    (row): row is ContentNodeDocumentRow =>
      row.kind === "document" && (isDataroom || row.datarooms.length > 0),
  );
}

/** Converge rule: show when anything is hidden; hide only when all visible. */
export function nextLibraryVisible(docs: ContentNodeDocumentRow[]): boolean {
  return docs.some((doc) => !doc.libraryVisible);
}

export function libraryNodeIds(items: ContentTableSelection): string[] {
  return [
    ...items.folders.map((f) => f.nodeId),
    ...items.documents.map((d) => d.nodeId),
    ...items.sections.map((s) => s.nodeId),
  ];
}

export function folderLikeIds(items: ContentTableSelection): string[] {
  return [
    ...items.folders.map((f) => f.id),
    ...items.sections.map((s) => s.id),
  ];
}

/** Drops rows whose ancestor is also selected (folder ops cascade server-side). */
export function topmostSelectionRows(rows: ContentNodeRow[]): ContentNodeRow[] {
  const parentById = new Map(rows.map((r) => [r.nodeId, r.parentId]));
  const selectedIds = new Set(parentById.keys());
  return rows.filter((row) => {
    let parentId: string | null = row.parentId;
    const seen = new Set<string>();
    while (parentId && selectedIds.has(parentId) && !seen.has(parentId)) {
      seen.add(parentId);
      parentId = parentById.get(parentId) ?? null;
    }
    return seen.size === 0;
  });
}

export function splitContentRows(
  rows: ContentNodeRow[],
): ContentTableSelection & {
  documentRows: ContentNodeDocumentRow[];
  folderRows: ContentNodeFolderRow[];
  sectionRows: ContentNodeSectionRow[];
} {
  const documents: ContentTableSelection["documents"] = [];
  const folders: ContentTableSelection["folders"] = [];
  const sections: ContentTableSelection["sections"] = [];
  const documentRows: ContentNodeDocumentRow[] = [];
  const folderRows: ContentNodeFolderRow[] = [];
  const sectionRows: ContentNodeSectionRow[] = [];
  for (const row of rows) {
    if (row.kind === "document") {
      documentRows.push(row);
      documents.push({
        id: row.documentId,
        name: row.name,
        nodeId: row.nodeId,
      });
    } else if (row.kind === "folder") {
      folderRows.push(row);
      folders.push({
        id: row.nodeId,
        name: row.name,
        nodeId: row.nodeId,
        documentsCount: row.subtreeCounts.documents,
        foldersCount: row.subtreeCounts.folders,
      });
    } else {
      sectionRows.push(row);
      sections.push({
        id: row.nodeId,
        name: row.name,
        nodeId: row.nodeId,
      });
    }
  }
  return {
    documents,
    folders,
    sections,
    documentRows,
    folderRows,
    sectionRows,
  };
}
