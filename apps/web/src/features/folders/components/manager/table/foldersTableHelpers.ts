import type { TreeFolder } from "@/features/content/server";
import type { LibraryFolder, RoomFolder } from "@/lib/types/content";

export function getTotalFolderCount(
  folder: LibraryFolder | RoomFolder,
): number {
  return folder.subtreeCounts.folders;
}

export function getTotalDocumentCount(
  folder: LibraryFolder | RoomFolder,
): number {
  return folder.subtreeCounts.documents;
}

interface SelectedFolder {
  id: string;
  name: string;
  documentsCount: number;
  foldersCount: number;
}

export function folderToSelectedFolder(
  folder: LibraryFolder | RoomFolder,
): SelectedFolder {
  return {
    id: folder.id,
    name: folder.name,
    documentsCount: getTotalDocumentCount(folder),
    foldersCount: getTotalFolderCount(folder),
  };
}

export function treeFolderToSelected(folder: TreeFolder): SelectedFolder {
  return {
    id: folder.id,
    name: folder.name,
    documentsCount: folder.documentsCount,
    foldersCount: folder.hasChildren ? 1 : 0,
  };
}
