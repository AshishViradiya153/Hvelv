import type { ExportFormat } from "@hvelv/shared/lib/exportFormat";

import type {
  DataroomPreview,
  DataroomPreviewDocument,
  DataroomPreviewFolder,
  DataroomPreviewSection,
} from "@/features/datarooms/server";
import type { ViewerCrumb } from "@/features/viewer/components/app/chrome/shell/header/buildUploadBreadcrumbs";

import type { FolderStats } from "../hooks/useRoomFolderStats";

export interface RoomViewerLayoutProps {
  linkId: string;
  previewData: DataroomPreview;
  isAwaitingPreview: boolean;
  contentBlur?: string | undefined;
  navigateToFolder: (folderId: string | null) => void;
  breadcrumbs: ViewerCrumb[];
  viewerId?: string | null | undefined;
  viewId?: string | undefined;
  viewAssetToken?: string | undefined;
  organizationId: string;
  isPreview: boolean;
  previewToken?: string | undefined;
  folderStats: FolderStats;
  currentItems: {
    folders: DataroomPreviewFolder[];
    documents: DataroomPreviewDocument[];
    sections: DataroomPreviewSection[];
    parentId: string | null;
  };
  hasDownloadableItems: boolean;
  handleBulkDownload: () => void;
  exportNotifyEmail: () => Promise<{ email: string; emailOptIn: boolean }>;
  handleIndexDownload: (format: ExportFormat) => void;
  enableIndexFile: boolean;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  viewerUploadEnabled: boolean;
  contentLayout?:
    | import("@/features/viewer/shared/branding/viewerBrandKit.ts").ViewerDataroomContentLayout
    | undefined;
}
