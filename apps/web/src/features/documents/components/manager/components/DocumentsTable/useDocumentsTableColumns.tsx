"use client";

import type { useCreateSection } from "@/features/content";
import type { PreviewSelection } from "@/features/documents/shared/delivery/documentPreview.ts";
import type { TrMsg } from "@/features/folders";
import type { ContentFilter } from "@/lib/constants";
import type { ContentCtx } from "@/lib/constants/content";

import type { useActions } from "../../hooks/useActions";
import type { DocumentsTableRow } from "./useDocumentsTable";

export interface DocumentsTableColumnsApi {
  organizationSlug: string;
  activeFilter: ContentFilter;
  space?: "library" | "personal" | undefined;
  context?: ContentCtx | undefined;
  isDataroom: boolean;
  setRenameDocument: (
    doc: { id: string; name: string; nodeId?: string | undefined } | null,
  ) => void;
  setPreviewDoc: (doc: PreviewSelection | null) => void;
  onCreateLink?: ((document: DocumentsTableRow) => void) | undefined;
  onAddVersion?: ((document: DocumentsTableRow) => void) | undefined;
  /** Archived room: mutating actions hidden/blocked, download remains. */
  readOnly?: boolean | undefined;
  documentActions: ReturnType<typeof useActions>;
  handleDocAssignTags: (document: DocumentsTableRow) => void;
  startRoomTransfer: (
    mode: "copy" | "move",
    document: DocumentsTableRow,
  ) => void;
  canPermanentDeleteInTrash: boolean;
  hasTrashRecovery: boolean;
  hasDatarooms: boolean;
  translateMessage: TrMsg;
  createSection: ReturnType<typeof useCreateSection>["createSection"];
}
