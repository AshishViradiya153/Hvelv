import {
  permissionGridDocumentSchema,
  permissionGridEntrySchema,
  type PermissionGridDocument,
  type PermissionGridEntry,
} from "@hvelv/shared/api/schemas/groups";

export type FolderWithPermission = PermissionGridEntry;

export const folderWithPermissionSchema = permissionGridEntrySchema;

/** Room folders containing this document; the tree lists it once. */
export type DocumentWithPermission = PermissionGridDocument;

export const documentWithPermissionSchema = permissionGridDocumentSchema;

export type FileOrFolder = {
  id: string;
  name: string;
  subItems?: FileOrFolder[] | undefined;
  permissions: {
    view: boolean;
    download: boolean;
    partialView?: boolean | undefined;
    partialDownload?: boolean | undefined;
  };
  itemType: "folder" | "doc";
  documentId?: string | undefined;
  parentId?: string | null | undefined;
  locationCount?: number | undefined;
};

export type ItemPermission = Record<
  string,
  { view: boolean; download: boolean; itemType: "folder" | "doc" }
>;

export type PermFlags = { view: boolean; download: boolean };

type PermissionLookup =
  | {
      canView?: boolean | undefined;
      canDownload?: boolean | undefined;
    }
  | undefined;

export function buildTree(
  folders: Array<{ id: string; name: string; parentId: string | null }>,
  documents: Array<{
    id: string;
    name: string;
    parentId: string | null;
    locationCount?: number | undefined;
  }>,
  getPermissions: (id: string) => PermissionLookup,
  parentId: string | null = null,
): FileOrFolder[] {
  const foldersByParent = new Map<string | null, typeof folders>();
  for (const folder of folders) {
    const list = foldersByParent.get(folder.parentId) ?? [];
    list.push(folder);
    foldersByParent.set(folder.parentId, list);
  }
  const documentsByFolder = new Map<string | null, typeof documents>();
  for (const doc of documents) {
    const list = documentsByFolder.get(doc.parentId) ?? [];
    list.push(doc);
    documentsByFolder.set(doc.parentId, list);
  }

  const addDocuments = (
    docList: Array<{
      id: string;
      name: string;
      parentId: string | null;
      locationCount?: number | undefined;
    }>,
    parentIdForDoc: string | null,
  ): FileOrFolder[] => {
    return docList.map((doc) => {
      const permission = getPermissions(doc.id);
      return {
        id: doc.id,
        documentId: doc.id,
        name: doc.name,
        permissions: {
          view: permission?.canView ?? true,
          download: permission?.canDownload ?? false,
          partialView: false,
          partialDownload: false,
        },
        itemType: "doc" as const,
        parentId: parentIdForDoc,
        locationCount: doc.locationCount,
      };
    });
  };

  const build = (
    currentParentId: string | null,
    seen: Set<string | null> = new Set(),
  ): FileOrFolder[] => {
    const result: FileOrFolder[] = [];
    if (seen.has(currentParentId)) return result;
    seen.add(currentParentId);

    for (const folder of foldersByParent.get(currentParentId) ?? []) {
      const subItems = build(folder.id, seen);
      const folderDocuments = addDocuments(
        documentsByFolder.get(folder.id) ?? [],
        folder.id,
      );
      const allSubItems = [...subItems, ...folderDocuments];

      const permission = getPermissions(folder.id);
      const folderPermissions = {
        view: permission?.canView ?? true,
        download: permission?.canDownload ?? false,
        partialView: false,
        partialDownload: false,
      };

      const someView = allSubItems.some((s) => s.permissions.view);
      const allView = allSubItems.every(
        (s) => s.permissions.view && !s.permissions.partialView,
      );
      const someDl = allSubItems.some((s) => s.permissions.download);
      const allDl = allSubItems.every(
        (s) => s.permissions.download && !s.permissions.partialDownload,
      );

      if (allSubItems.length === 0) {
        folderPermissions.partialView = false;
        folderPermissions.partialDownload = false;
      } else {
        folderPermissions.view = someView;
        folderPermissions.partialView = someView && !allView;
        folderPermissions.download = someDl;
        folderPermissions.partialDownload = someDl && !allDl;
      }

      result.push({
        id: folder.id,
        name: folder.name,
        subItems: allSubItems,
        permissions: folderPermissions,
        itemType: "folder",
        parentId: folder.parentId,
      });
    }

    if (currentParentId === null) {
      result.push(...addDocuments(documentsByFolder.get(null) ?? [], null));
    }

    return result;
  };

  return build(parentId);
}

export function findItemAndParents(
  items: FileOrFolder[],
  targetId: string,
  parents: FileOrFolder[] = [],
): { item: FileOrFolder; parents: FileOrFolder[] } | null {
  for (const item of items) {
    if (item.id === targetId) {
      return { item, parents };
    }
    if (item.subItems) {
      const result = findItemAndParents(item.subItems, targetId, [
        ...parents,
        item,
      ]);
      if (result) return result;
    }
  }
  return null;
}

function updateSubItems(
  items: FileOrFolder[],
  viewState: boolean,
  downloadState: boolean,
): FileOrFolder[] {
  return items.map((item) => ({
    ...item,
    permissions: {
      ...item.permissions,
      view: viewState,
      partialView: false,
      partialDownload: false,
      download: downloadState,
    },
    subItems: item.subItems
      ? updateSubItems(item.subItems, viewState, downloadState)
      : undefined,
  }));
}

function updateParentPermissions(
  parent: FileOrFolder,
  subItems: FileOrFolder[],
): FileOrFolder {
  const someView = subItems.some((s) => s.permissions.view);
  const allView = subItems.every(
    (s) => s.permissions.view && !s.permissions.partialView,
  );
  const someDl = subItems.some((s) => s.permissions.download);
  const allDl = subItems.every(
    (s) => s.permissions.download && !s.permissions.partialDownload,
  );
  return {
    ...parent,
    permissions: {
      view: someView,
      partialView: someView && !allView,
      download: someDl,
      partialDownload: someDl && !allDl,
    },
    subItems,
  };
}

// Toggle: update item, cascade down, recompute ancestors. Immutable.
export function applyPermissionUpdate(
  items: FileOrFolder[],
  id: string,
  parents: FileOrFolder[],
  updatedPermissions: PermFlags,
): FileOrFolder[] {
  const updateItemInTree = (treeItems: FileOrFolder[]): FileOrFolder[] => {
    return treeItems.map((currentItem) => {
      if (currentItem.id === id) {
        const updatedItem = {
          ...currentItem,
          permissions: {
            view: updatedPermissions.view,
            download: updatedPermissions.download,
            partialView: false,
            partialDownload: false,
          },
        };

        if (updatedItem.itemType === "folder") {
          updatedItem.subItems = updateSubItems(
            updatedItem.subItems || [],
            updatedPermissions.view,
            updatedPermissions.download,
          );
        }

        return updatedItem;
      }

      if (parents.some((parent) => parent.id === currentItem.id)) {
        const updatedSubItems = currentItem.subItems
          ? updateItemInTree(currentItem.subItems)
          : [];
        return updateParentPermissions(currentItem, updatedSubItems);
      }

      if (currentItem.subItems) {
        return {
          ...currentItem,
          subItems: updateItemInTree(currentItem.subItems),
        };
      }
      return currentItem;
    });
  };

  return updateItemInTree(items);
}

export function collectPermissionChanges(
  // Kept for call-site compatibility; ancestors are deliberately NOT
  // persisted (see below).
  _updatedTree: FileOrFolder[],
  item: FileOrFolder,
  _parents: FileOrFolder[],
  updatedPermissions: PermFlags,
): ItemPermission {
  const changes: ItemPermission = {
    [item.id]: {
      view: updatedPermissions.view,
      download: updatedPermissions.download,
      itemType: item.itemType,
    },
  };

  const collectSubs = (subs: FileOrFolder[] | undefined) => {
    if (!subs) return;
    subs.forEach((s) => {
      changes[s.id] = {
        view: updatedPermissions.view,
        download: updatedPermissions.download,
        itemType: s.itemType,
      };
      collectSubs(s.subItems);
    });
  };
  collectSubs(item.subItems);

  return changes;
}
