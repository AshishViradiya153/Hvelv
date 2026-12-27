"use client";

import type { ReactNode } from "react";

import { BulkLibraryVisibleDialog } from "@/components/common/BulkLibraryVisibleDialog";
import { BulkMoveSpaceDialog } from "@/components/common/BulkMoveSpaceDialog";
import { PermanentDeleteDialog } from "@/components/common/PermanentDeleteDialog";
import { RestoreDialog } from "@/components/common/RestoreDialog";
import { LinkedRoomsDialog } from "@/features/datarooms";
import { MoveToFolderDialog, MoveToTrashDialog } from "@/features/folders";

import { ContentDialogsContext } from "./context";
import type { ContentDialogsController } from "./types";
import { useContentDialogController } from "./useContentDialogs";

interface ContentDialogsProps {
  controller: ContentDialogsController;
  organizationSlug: string;
}

export function ContentDialogs({
  controller,
  organizationSlug,
}: ContentDialogsProps) {
  const { request, close, linkedRoomsMessage, closeLinkedRooms } = controller;
  const items = request?.items ?? {};
  const onSuccess = () => {
    if (request) void request.onSuccess?.(request.items);
  };
  const isDataroom = request?.isDataroom ?? false;

  return (
    <>
      {request?.kind === "trash" ? (
        <MoveToTrashDialog
          isOpen
          onClose={close}
          onConfirm={() => request.onConfirm(request.items)}
          items={items}
          onSuccess={onSuccess}
          isDataroom={isDataroom}
        />
      ) : null}

      {request?.kind === "move" ? (
        <MoveToFolderDialog
          isOpen
          onClose={close}
          onConfirm={(targetFolderId) =>
            request.onConfirm(request.items, targetFolderId)
          }
          scope={request.scope}
          items={items}
          excludeFolderIds={request.excludeFolderIds}
          onSuccess={onSuccess}
        />
      ) : null}

      {request?.kind === "restore" ? (
        <RestoreDialog
          isOpen
          onClose={close}
          onConfirm={() => request.onConfirm(request.items)}
          items={items}
          onSuccess={onSuccess}
          isDataroom={isDataroom}
        />
      ) : null}

      {request?.kind === "delete" ? (
        <PermanentDeleteDialog
          isOpen
          onClose={close}
          onConfirm={() => request.onConfirm(request.items)}
          items={items}
          onSuccess={onSuccess}
          isDataroom={isDataroom}
        />
      ) : null}

      {request?.kind === "move-across-spaces" ? (
        <BulkMoveSpaceDialog
          isOpen
          onClose={close}
          onConfirm={() => request.onConfirm(request.items)}
          items={items}
          toSpace={request.toSpace}
          onSuccess={onSuccess}
        />
      ) : null}

      {request?.kind === "library-visible" ? (
        <BulkLibraryVisibleDialog
          isOpen
          onClose={close}
          onConfirm={() => request.onConfirm(request.items)}
          items={items}
          libraryVisible={request.libraryVisible}
          onSuccess={onSuccess}
        />
      ) : null}

      {linkedRoomsMessage ? (
        <LinkedRoomsDialog
          isOpen
          onOpenChange={(open) => {
            if (!open) closeLinkedRooms();
          }}
          title={linkedRoomsMessage.title}
          description={linkedRoomsMessage.description}
          datarooms={linkedRoomsMessage.datarooms}
          organizationSlug={organizationSlug}
        />
      ) : null}
    </>
  );
}

interface ContentDialogsProviderProps {
  organizationSlug: string;
  children: ReactNode;
}

export function ContentDialogsProvider({
  organizationSlug,
  children,
}: ContentDialogsProviderProps) {
  const controller = useContentDialogController(true);
  return (
    <ContentDialogsContext.Provider value={controller}>
      {children}
      <ContentDialogs
        controller={controller}
        organizationSlug={organizationSlug}
      />
    </ContentDialogsContext.Provider>
  );
}
