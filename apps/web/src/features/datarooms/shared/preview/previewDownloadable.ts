import type { DataroomPreview } from "@/features/datarooms/server/types";

export function previewHasDownloadable(
  preview: DataroomPreview | null | undefined,
): boolean {
  if (!preview) return false;
  for (const docs of Object.values(preview.documentsByFolder)) {
    if (docs.some((doc) => doc.permissions.canDownload)) return true;
  }
  return false;
}

export function folderHasDownloadable(
  preview: DataroomPreview,
  folderId: string,
): boolean {
  const walk = (id: string): boolean => {
    const docs = preview.documentsByFolder[id] || [];
    if (docs.some((doc) => doc.permissions.canDownload)) return true;
    const children = preview.folderTree.children[id] || [];
    return children.some((child) => walk(child.id));
  };
  return walk(folderId);
}
