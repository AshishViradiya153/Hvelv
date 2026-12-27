import type {
  DocListUploadedByViewer,
  DocumentListOwnerUser,
  SourceLinkRef,
} from "@/lib/utils/documentAddedByDisplay";

/** `processing` is optional to keep client code off server-only types. */
export interface LibraryDocument {
  id: string;
  /** LIBRARY placement node id when known (unified content list / rename REST). */
  nodeId?: string | undefined;
  name: string;
  parentId: string | null;
  createdAt: Date;
  updatedAt?: Date | undefined;
  deletedAt: Date | null;
  type: string | null;
  contentType: string | null;
  fileSize?: number | null | undefined;
  pageCount: number | null;
  /** Stored LibreOffice PDF backing dashboard preview and search for docs/slides. */
  convertedPdfPath?: string | null | undefined;
  isAgreement: boolean;
  libraryVisible: boolean;
  downloadOnly?: boolean | undefined;
  owner: DocumentListOwnerUser | null;
  uploadedByViewer: DocListUploadedByViewer | null;
  sourceLink: SourceLinkRef | null;
  processing?:
    | {
        versionId: string | null;
        shouldShow: boolean;
        failed?: boolean | undefined;
      }
    | undefined;
  _count: {
    links: number;
    views: number;
  };
  datarooms: Array<{
    id: string;
    name: string;
  }>;
  tagIds: string[];
}
