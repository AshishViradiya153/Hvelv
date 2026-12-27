import "server-only";

import type { SubtreeCounts } from "@/features/content/server";

export interface DataroomPreviewFolder {
  id: string;
  name: string;
  parentId: string | null;
  position: string | null;
  indexNumber: number | null;
  createdAt: Date;
  updatedAt: Date;
  subtreeCounts: SubtreeCounts;
  permissions: {
    canView: boolean;
    canDownload: boolean;
  };
}

export interface DataroomPreviewSection {
  id: string;
  name: string;
  parentId: string | null;
  position: string | null;
  indexNumber: number | null;
  createdAt: Date;
  updatedAt: Date;
  permissions: {
    canView: boolean;
    canDownload: boolean;
  };
}

export interface DataroomPreviewDocument {
  id: string;
  parentId: string | null;
  position: string | null;
  indexNumber: number | null;
  createdAt: Date;
  document: {
    id: string;
    name: string;
    downloadOnly: boolean | null;
    versions: Array<{
      id: string;
      versionNumber: number;
      type: string | null;
      contentType: string | null;
      fileSize: number | null;
      hasPages: boolean;
      pageCount: number | null;
      updatedAt: Date;
    }>;
  };
  permissions: {
    canView: boolean;
    canDownload: boolean;
  };
}

export interface DataroomPreview {
  dataroom: {
    id: string;
    name: string;
    description: string | null;
    enableQA: boolean;
    createdAt: Date;
  };
  folders: DataroomPreviewFolder[];
  sections: DataroomPreviewSection[];
  folderTree: {
    root: DataroomPreviewFolder[];
    children: Record<string, DataroomPreviewFolder[]>;
  };
  documentsByFolder: Record<string, DataroomPreviewDocument[]>;
  permissions: {
    hasGroupRestrictions: boolean;
    hasLinkRestrictions: boolean;
    totalFolders: number;
    totalDocuments: number;
    allowDownload: boolean;
  };
  /** True when the room exceeded the preview node cap (partial tree). */
  truncated?: boolean | undefined;
}

export interface DataroomView {
  message: string;
  type?: string | undefined;
  viewId?: string | undefined;
  dataroomViewId?: string | undefined;
  isPreview?: boolean | undefined;
  verificationToken?: boolean | undefined;
  viewerId?: string | undefined;
  sessionId?: string | undefined;
  viewerEmail?: string | undefined;
  viewAssetToken?: string | undefined;
  isTeamMember?: boolean | undefined;
  previewData?: DataroomPreview | undefined;
  resetVerification?: boolean | undefined;
}
