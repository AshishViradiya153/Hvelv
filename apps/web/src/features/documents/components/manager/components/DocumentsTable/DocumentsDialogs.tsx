"use client";

import dynamic from "next/dynamic";

import { AddToRoomDialog, TransferToRoomDialog } from "@/features/datarooms";
import { RenameDocumentDialog } from "@/features/documents/components";
import { AssignTagsDialogHost } from "@/features/tags";

import type { useDocumentsTable } from "./useDocumentsTable";

const DocPreviewSheet = dynamic(
  () =>
    import("@/features/documents/components/preview/DocPreviewSheet").then(
      (mod) => mod.DocPreviewSheet,
    ),
  { ssr: false },
);

const CreateLinkSheet = dynamic(
  () =>
    import("@/features/links").then((mod) => ({
      default: mod.CreateLinkSheet,
    })),
  { ssr: false },
);

const AddVersionButton = dynamic(
  () =>
    import("@/features/documents/components/versions/components/AddVersionButton").then(
      (mod) => ({ default: mod.AddVersionButton }),
    ),
  { ssr: false },
);

const ReplaceAgreementButton = dynamic(
  () =>
    import("@/features/agreements").then((mod) => ({
      default: mod.ReplaceAgreementButton,
    })),
  { ssr: false },
);

interface DocumentsDialogsProps {
  organizationSlug: string;
  organizationId: string;
  data: ReturnType<typeof useDocumentsTable>;
  table: { resetRowSelection: () => void };
}

export function DocumentsDialogs({
  organizationSlug,
  organizationId,
  data,
  table,
}: DocumentsDialogsProps) {
  const {
    isDataroom,
    space,
    context,
    isTransferRoomOpen,
    setTransferRoomOpen,
    transferToOtherMode,
    addToRoomMode,
    isAddRoomOpen,
    setAddRoomOpen,
    setSelectedItems,
    renameDocument,
    setRenameDocument,
    previewDoc,
    setPreviewDoc,
    shareTarget,
    shareOpen,
    setShareOpen,
    linkPresets,
    agreements,
    addVersionTarget,
    setAddVersionTarget,
    handleSuccess,
    assignTagsFlow,
    workbenchTabs,
    invalidateOrgContent,
    invalidateRoomCaches,
    trashGate,
    roomsGate,
  } = data;

  return (
    <>
      {trashGate.LimitDialog}
      {roomsGate.LimitDialog}
      {isDataroom && context?.type === "dataroom" && "dataroomId" in context
        ? isTransferRoomOpen && (
            <TransferToRoomDialog
              onClose={() => {
                setTransferRoomOpen(false);
                setSelectedItems({ documents: [], folders: [] });
                table.resetRowSelection();
              }}
              organizationId={organizationId}
              organizationSlug={organizationSlug}
              sourceDataRoomId={context.dataroomId}
              mode={transferToOtherMode}
              items={{
                folders: data.selectedItems.folders ?? [],
                documents: data.selectedItems.documents ?? [],
              }}
              onSuccess={() => handleSuccess()}
            />
          )
        : null}
      {!isDataroom && (
        <AddToRoomDialog
          isOpen={isAddRoomOpen}
          onClose={() => {
            setAddRoomOpen(false);
            setSelectedItems({ documents: [], folders: [] });
          }}
          organizationId={organizationId}
          organizationSlug={organizationSlug}
          items={data.selectedItems}
          mode={addToRoomMode}
          onSuccess={() => handleSuccess()}
        />
      )}
      <AssignTagsDialogHost
        session={assignTagsFlow.session}
        tagOptions={assignTagsFlow.tagOptions}
        handleCreateTag={assignTagsFlow.handleCreateTag}
        isAssignTagsPending={assignTagsFlow.isAssignTagsPending}
        onClose={assignTagsFlow.close}
        saveTagIdsMany={assignTagsFlow.saveTagIdsMany}
        onAfterSave={async () => {
          if (isDataroom && context?.type === "dataroom") {
            await invalidateRoomCaches(organizationSlug, context.dataroomId);
          } else {
            await invalidateOrgContent(organizationSlug);
          }
        }}
        onClearSelection={() => table.resetRowSelection()}
        LimitDialog={assignTagsFlow.LimitDialog}
      />

      {renameDocument && (
        <RenameDocumentDialog
          isOpen
          onClose={() => setRenameDocument(null)}
          documentId={renameDocument.id}
          documentName={renameDocument.name}
          organizationId={organizationId}
          nodeId={renameDocument.nodeId}
          dataRoomId={
            isDataroom && context?.type === "dataroom"
              ? context.dataroomId
              : undefined
          }
          space={space}
          onSuccess={(newName) => {
            workbenchTabs.renameDocument(renameDocument.id, newName);
            void handleSuccess();
          }}
        />
      )}

      {previewDoc ? (
        <DocPreviewSheet
          open
          kind={previewDoc.kind}
          onOpenChange={(open) => {
            if (!open) {
              setPreviewDoc(null);
            }
          }}
          organizationSlug={organizationSlug}
          documentId={previewDoc.id}
          documentName={previewDoc.name}
          trashed={previewDoc.trashed}
          space={space === "personal" ? "personal" : undefined}
          dataroomId={
            isDataroom && context?.type === "dataroom"
              ? context.dataroomId
              : undefined
          }
        />
      ) : null}

      {shareTarget ? (
        <CreateLinkSheet
          isOpen={shareOpen}
          onClose={() => setShareOpen(false)}
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          linkPresets={linkPresets}
          agreements={agreements}
          documentId={shareTarget.documentId}
          dataRoomId={shareTarget.dataRoomId}
          documentType={shareTarget.documentType}
          documentDownloadOnly={shareTarget.downloadOnly}
        />
      ) : null}

      {addVersionTarget ? (
        addVersionTarget.isAgreement ? (
          <ReplaceAgreementButton
            key={addVersionTarget.id}
            documentId={addVersionTarget.id}
            organizationSlug={organizationSlug}
            documentType={addVersionTarget.documentType}
            onSuccess={() => setAddVersionTarget(null)}
          />
        ) : (
          <AddVersionButton
            key={addVersionTarget.id}
            open
            hideTrigger
            documentId={addVersionTarget.id}
            organizationSlug={organizationSlug}
            documentContentType={addVersionTarget.documentContentType}
            documentType={addVersionTarget.documentType}
            onOpenChange={(open) => {
              if (!open) setAddVersionTarget(null);
            }}
          />
        )
      ) : null}
    </>
  );
}
