import type {
  DataroomPreview,
  DataroomPreviewDocument,
  DataroomPreviewFolder,
  DataroomPreviewSection,
} from "@/features/datarooms/server";

export type RoomContentItems = {
  folders: DataroomPreviewFolder[];
  documents: DataroomPreviewDocument[];
  sections: DataroomPreviewSection[];
  parentId: string | null;
};

/** Trim + lowercase + collapse whitespace for stable matching. */
function normalizeRoomSearchQuery(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Reject punctuation-only queries (e.g. "/") that would match every path. */
function isMeaningfulQuery(query: string): boolean {
  return /[\p{L}\p{N}]/u.test(query);
}

function matchesQuery(haystack: string, query: string): boolean {
  return haystack.toLowerCase().includes(query);
}

/** folderId → "Parent / Child" path, cycle-safe on malformed parent links */
export function buildFolderPathLabels(
  preview: DataroomPreview,
): Map<string, string> {
  const byId = new Map(preview.folders.map((folder) => [folder.id, folder]));
  const cache = new Map<string, string>();

  const pathFor = (id: string, stack: Set<string>): string => {
    const cached = cache.get(id);
    if (cached != null) return cached;
    if (stack.has(id)) {
      cache.set(id, "");
      return "";
    }

    const folder = byId.get(id);
    if (!folder) {
      cache.set(id, "");
      return "";
    }

    stack.add(id);
    let label = folder.name;
    if (folder.parentId) {
      const parentPath = pathFor(folder.parentId, stack);
      label = parentPath ? `${parentPath} / ${folder.name}` : folder.name;
    }
    stack.delete(id);
    cache.set(id, label);
    return label;
  };

  for (const folder of preview.folders) {
    pathFor(folder.id, new Set());
  }
  return cache;
}

/** Empty query → current folder; else room-wide (folders by path, docs by name). */
export function resolveRoomContentItems(
  preview: DataroomPreview,
  current: RoomContentItems,
  rawQuery: string,
  pathLabels?: Map<string, string>,
): { items: RoomContentItems; isSearching: boolean } {
  const query = normalizeRoomSearchQuery(rawQuery);
  if (!query || !isMeaningfulQuery(query)) {
    return { items: current, isSearching: false };
  }

  const paths = pathLabels ?? buildFolderPathLabels(preview);

  const folders = preview.folders
    .filter((folder) => {
      if (!folder.permissions.canView) return false;
      const path = paths.get(folder.id) ?? folder.name;
      return matchesQuery(path, query);
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const documents: DataroomPreviewDocument[] = [];
  for (const list of Object.values(preview.documentsByFolder)) {
    for (const doc of list) {
      if (!doc.permissions.canView) continue;
      if (matchesQuery(doc.document.name, query)) {
        documents.push(doc);
      }
    }
  }
  documents.sort((a, b) => a.document.name.localeCompare(b.document.name));

  return {
    items: {
      folders,
      documents,
      sections: [],
      parentId: current.parentId,
    },
    isSearching: true,
  };
}
