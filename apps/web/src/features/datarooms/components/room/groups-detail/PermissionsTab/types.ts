export type { FileOrFolder, ItemPermission } from "@/features/sharing";

export type PermissionUpdate = {
  documentId?: string | undefined;
  folderId?: string | undefined;
  canView: boolean;
  canDownload: boolean;
};
