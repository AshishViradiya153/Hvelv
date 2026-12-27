import type { SubtreeCounts } from "@/features/content/server/nodes/service/lifecycle/subtreeCounts";
import type { DocProcessing } from "@/features/content/server/queries/documents/docListShared";
import type {
  DocListUploadedByViewer,
  DocumentListOwnerUser,
  SourceLinkRef,
} from "@/lib/utils/documentAddedByDisplay";

type FolderUploadedByViewer = { id: string; email: string };

export interface LibraryFolder {
  id: string;
  name: string;
  createdAt: Date;
  deletedAt: Date | null;
  owner: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  } | null;
  uploadedByViewer: FolderUploadedByViewer | null;
  subtreeCounts: SubtreeCounts;
  tagIds: string[];
}

export interface RoomFolder {
  id: string;
  name: string;
  parentId: string | null;
  position: string | null;
  indexNumber: number | null;
  createdAt: Date;
  deletedAt: Date | null;
  owner: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  } | null;
  uploadedByViewer: FolderUploadedByViewer | null;
  subtreeCounts: SubtreeCounts;
  tagIds: string[];
}

export interface RoomDocument {
  id: string;
  /** Placement node id in the room (the id above is the content id). */
  nodeId: string;
  name: string;
  parentId: string | null;
  position: string | null;
  indexNumber: number | null;
  createdAt: Date;
  deletedAt: Date | null;
  type: string | null;
  contentType: string | null;
  isAgreement: boolean;
  libraryVisible: boolean;
  downloadOnly?: boolean | undefined;
  owner: DocumentListOwnerUser | null;
  uploadedByViewer: DocListUploadedByViewer | null;
  sourceLink: SourceLinkRef | null;
  processing?: DocProcessing | undefined;
  /** Stored LibreOffice PDF backing dashboard preview and search for docs/slides. */
  convertedPdfPath?: string | null | undefined;
  _count: {
    links: number;
    views: number;
  };
  tagIds: string[];
}

export interface DocumentDetail {
  id: string;
  /** Primary placement (library, else personal) node id for tag targeting. */
  nodeId?: string | null | undefined;
  name: string;
  description: string | null;
  type: string | null;
  contentType: string | null;
  createdAt: Date;
  pageCount: number | null;
  fileSize: number | null;
  downloadOnly: boolean;
  viewOrientation: "HORIZONTAL" | "VERTICAL";
  metadata: unknown;
  isAgreement: boolean;
  isArchived: boolean;
  rowVersion: number;
  agreementLinksCount: number;
  libraryVisible: boolean;
  parentId: string | null;
  tagIds: string[];
  datarooms: Array<{
    id: string;
    name: string;
  }>;
  versions?:
    | Array<{
        id: string;
        versionNumber: number;
      }>
    | undefined;
  processing?: DocProcessing | undefined;
}
