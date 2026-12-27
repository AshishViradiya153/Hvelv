import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  isOrgRestoreBlocked,
  isPersonalScope,
  moveNodesAcrossSpaces,
  restoreBlockedDescription,
  restoreBlockedTitle,
  type ContentDialogItems,
  type ContentScope,
  type LinkedRoomsMessage,
} from "@/features/content";
import { runOrgDocDownloadWithToast } from "@/features/documents/shared/delivery/downloadOrgDocument.ts";
import { linkedRoomsMessage } from "@/features/documents/shared/linkedRoomsMessage";
import { useOpenFolderId } from "@/hooks/layout/useOpenFolderId";
import { setLibraryVisible } from "@/lib/actions/libraryVisible";
import type { ContentFilter } from "@/lib/constants";
import type { ContentCtx } from "@/lib/constants/content";
import {
  invalidateOrgDocs,
  invalidateOrgFolders,
  invalidateRoomDocs,
} from "@/lib/query/invalidation";
import type { RoomDocument } from "@/lib/types/content";
import type { LibraryDocument } from "@/lib/types/document";

type DocumentRow = LibraryDocument | RoomDocument;

interface DocumentActionsProps {
  organizationSlug: string;
  organizationId: string;
  activeFilter?: ContentFilter | undefined;
  isDataroom: boolean;
  scope: ContentScope;
  context?: ContentCtx | undefined;
  setSelectedItems: (items: ContentDialogItems) => void;
  openTrash: (items: ContentDialogItems) => void;
  openRestore: (items: ContentDialogItems) => void;
  openDelete: (items: ContentDialogItems) => void;
  openMove: (items: ContentDialogItems) => void;
  openLinkedRooms: (message: LinkedRoomsMessage) => void;
  setAddRoomOpen: (open: boolean) => void;
  setAddToRoomMode?: ((mode: "add" | "move") => void) | undefined;
  hasTrashRecovery: boolean;
  canPermanentDelete: boolean;
  onTrashLocked?: (() => void) | undefined;
  guardRooms: (onAllow: () => void) => void;
  /** Clears table selection after a single-row move leaves the listing. */
  onClearSelection?: (() => void) | undefined;
}

function documentItems(document: DocumentRow): ContentDialogItems {
  return {
    documents: [
      {
        id: document.id,
        name: document.name,
        nodeId:
          "nodeId" in document && typeof document.nodeId === "string"
            ? document.nodeId
            : undefined,
      },
    ],
    folders: [],
  };
}

export function useActions({
  organizationSlug,
  organizationId,
  activeFilter = "organization",
  isDataroom,
  scope,
  context,
  setSelectedItems,
  openTrash,
  openRestore,
  openDelete,
  openMove,
  openLinkedRooms,
  setAddRoomOpen,
  setAddToRoomMode = () => {},
  hasTrashRecovery,
  canPermanentDelete,
  onTrashLocked,
  guardRooms,
  onClearSelection,
}: DocumentActionsProps) {
  const { t, i18n } = useLingui();
  const translate = useMemo(() => msgTr(i18n), [i18n]);
  const openFolderId = useOpenFolderId();

  const handleMoveToTrash = useCallback(
    (document: DocumentRow) => {
      if ("datarooms" in document && document.datarooms.length > 0) {
        const rooms = linkedRoomsMessage(document.datarooms, translate);
        if (rooms) openLinkedRooms(rooms);
        return;
      }

      if (!hasTrashRecovery) {
        onTrashLocked?.();
        return;
      }

      openTrash(documentItems(document));
    },
    [hasTrashRecovery, onTrashLocked, openLinkedRooms, openTrash, translate],
  );

  const handleSingleDocumentRestore = useCallback(
    (document: DocumentRow) => {
      if (!hasTrashRecovery) {
        onTrashLocked?.();
        return;
      }

      if (
        isOrgRestoreBlocked({ scope, folderId: openFolderId, activeFilter })
      ) {
        toast.error(i18n._(restoreBlockedTitle), {
          description: i18n._(restoreBlockedDescription),
        });
        return;
      }

      openRestore(documentItems(document));
    },
    [
      activeFilter,
      hasTrashRecovery,
      i18n,
      onTrashLocked,
      openFolderId,
      openRestore,
      scope,
    ],
  );

  const deleteDocumentPermanently = useCallback(
    (document: DocumentRow) => {
      if (isDataroom && activeFilter !== "deleted" && hasTrashRecovery) {
        handleMoveToTrash(document);
        return;
      }
      if (
        activeFilter !== "deleted" &&
        !hasTrashRecovery &&
        !canPermanentDelete
      ) {
        toast.error(t`Only admins and owners can permanently delete.`);
        return;
      }
      if ("datarooms" in document && document.datarooms.length > 0) {
        const rooms = linkedRoomsMessage(document.datarooms, translate);
        if (rooms) openLinkedRooms(rooms);
        return;
      }
      openDelete(documentItems(document));
    },
    [
      isDataroom,
      activeFilter,
      hasTrashRecovery,
      canPermanentDelete,
      t,
      translate,
      handleMoveToTrash,
      openDelete,
      openLinkedRooms,
    ],
  );

  const handleMoveToFolder = useCallback(
    (document: DocumentRow) => {
      openMove(documentItems(document));
    },
    [openMove],
  );

  const handleMoveAcrossSpaces = useCallback(
    (document: DocumentRow) => {
      const nodeId =
        "nodeId" in document && typeof document.nodeId === "string"
          ? document.nodeId
          : document.id;
      const promise = moveNodesAcrossSpaces(
        [nodeId],
        isPersonalScope(scope) ? "personal" : "library",
        translate,
      ).then(async (result) => {
        if (!result.success) {
          throw new Error(result.error || t`Failed to move document`);
        }
        await Promise.all([
          invalidateOrgDocs(organizationSlug),
          invalidateOrgFolders(organizationSlug),
        ]);
        onClearSelection?.();
        return result;
      });
      toast.promise(promise, {
        loading: t`Moving document...`,
        success: t`Document moved`,
        error: (error: unknown) =>
          error instanceof Error ? error.message : t`Failed to move document`,
      });
    },
    [onClearSelection, organizationSlug, scope, t, translate],
  );

  const handleAddDocToRoom = useCallback(
    (document: DocumentRow, mode: "add" | "move" = "add") => {
      guardRooms(() => {
        setSelectedItems(documentItems(document));
        setAddToRoomMode(mode);
        setAddRoomOpen(true);
      });
    },
    [guardRooms, setSelectedItems, setAddToRoomMode, setAddRoomOpen],
  );

  const downloadDocument = useCallback(
    (document: DocumentRow) => {
      const dataroomId =
        context?.type === "dataroom" ? context.dataroomId : undefined;

      runOrgDocDownloadWithToast(
        {
          organizationSlug,
          documentId: document.id,
          documentName: document.name,
          dataroomId,
          space: isPersonalScope(scope) ? "personal" : undefined,
        },
        {
          loading: t`Preparing download...`,
          success: t`File downloaded successfully`,
          error: (err) =>
            err instanceof Error ? err.message : t`Failed to download document`,
        },
      );
    },
    [organizationSlug, context, scope, t],
  );

  const handleSetLibraryVisible = useCallback(
    (document: DocumentRow, libraryVisible: boolean) => {
      const promise = setLibraryVisible({
        documentId: document.id,
        libraryVisible,
        organizationId,
      }).then(async (result) => {
        if (!result.success) {
          throw new Error(result.error || t`Failed to update document`);
        }
        await Promise.all([
          invalidateOrgDocs(organizationSlug),
          invalidateOrgFolders(organizationSlug),
          ...(isDataroom && context?.type === "dataroom"
            ? [invalidateRoomDocs(organizationSlug, context.dataroomId)]
            : []),
        ]);
        return result;
      });

      toast.promise(promise, {
        loading: libraryVisible
          ? t`Showing in All Documents...`
          : t`Hiding from All Documents...`,
        success: libraryVisible
          ? t`Shown in All Documents`
          : t`Hidden from All Documents`,
        error: (error: unknown) =>
          error instanceof Error ? error.message : t`Failed to update document`,
      });
    },
    [context, isDataroom, organizationId, organizationSlug, t],
  );

  // Stable identity: consumers feed this object into column memo deps;
  // a fresh literal per render would rebuild the whole ColumnDef[].
  return useMemo(
    () => ({
      handleMoveToTrash,
      handleSingleDocumentRestore,
      deleteDocumentPermanently,
      handleMoveToFolder,
      handleMoveAcrossSpaces,
      handleAddDocToRoom,
      downloadDocument,
      handleSetLibraryVisible,
    }),
    [
      handleMoveToTrash,
      handleSingleDocumentRestore,
      deleteDocumentPermanently,
      handleMoveToFolder,
      handleMoveAcrossSpaces,
      handleAddDocToRoom,
      downloadDocument,
      handleSetLibraryVisible,
    ],
  );
}
