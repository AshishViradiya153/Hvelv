"use client";

import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import {
  ResizableSheetContent,
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";
import type { Table } from "@hvelv/ui/types/dataTable";

import { SheetBody } from "@/components/common/SheetLayout";
import { UnsavedChangesDialog } from "@/components/common/UnsavedChangesDialog";
import type { AdvancedGate } from "@/features/billing";
import { GenerateIndexDialog } from "@/features/datarooms";
import { ArchiveLinkDialog } from "@/features/links/components/dialogs/ArchiveLinkDialog";
import { ChangeDocDialog } from "@/features/links/components/dialogs/ChangeDocDialog";
import { EmbedCodeDialog } from "@/features/links/components/dialogs/EmbedCodeDialog";
import { LinkPermissionsSidebar } from "@/features/links/components/dialogs/LinkPermissionsSidebar";
import type { Link } from "@/features/links/hooks/useLinks";
import { SendInviteDialog } from "@/features/sharing";
import { AssignTagsDialogHost } from "@/features/tags";

import { resolveEmbedUrl } from "../../utils/linkUrl";
import type { LinksTableActionsApi } from "./useLinksTableActions";
import type { LinksTableBulkArchiveApi } from "./useLinksTableBulkArchive";
import type { LinksTableStateApi } from "./useLinksTableState";

const CreateLinkSheet = dynamic(
  () =>
    import("@/features/links/components/dialogs/CreateLinkSheet").then((m) => ({
      default: m.CreateLinkSheet,
    })),
  { ssr: false },
);

const BulkLinksSheet = dynamic(
  () =>
    import("@/features/links/components/bulk/BulkLinksSheet").then((m) => ({
      default: m.BulkLinksSheet,
    })),
  { ssr: false },
);

interface LinksTableDialogsProps {
  state: LinksTableStateApi;
  actions: LinksTableActionsApi;
  bulkArchive: LinksTableBulkArchiveApi;
  table: Table<Link>;
  shared: AdvancedGate | undefined;
}

export function Dialogs({
  state,
  actions,
  bulkArchive,
  table,
  shared,
}: LinksTableDialogsProps) {
  const { t } = useLingui();
  const {
    isBulkOpen,
    setBulkOpen,
    embedDialogLink,
    isEmbedOpen,
    setEmbedOpen,
    setEmbedDialogLink,
    editingLink,
    isEditOpen,
    documentId,
    dataRoomId,
    organizationSlug,
    organizationId,
    linkPresets,
    agreements,
    documentDownloadOnly,
    documentType,
    fileRequestMode,
    advGate,
    isIndexOpen,
    setIndexOpen,
    setIndexDialogLink,
    indexDialogLink,
    permissionsLink,
    isPermissionsOpen,
    setIsPermissionsOpen,
    setPermissionsLink,
    scrollToNewFiles,
    setScrollToNewFiles,
    hasPendingPermChangesRef,
    confirmPermsClose,
    setConfirmPermsClose,
    isBulkArchiveOpen,
    bulkArchiveLinks,
    isArchivedView,
    owned,
    organization,
    resourceName,
    groupId,
    sendInvitationLink,
    setSendInvitationLink,
    retargetLink,
    setRetargetLink,
    assignTagsFlow,
  } = state;
  const { handleEditClose, handleSuccess } = actions;
  const { handleBulkArchiveClose, handleBulkArchiveConfirm } = bulkArchive;

  return (
    <>
      {embedDialogLink && (
        <EmbedCodeDialog
          open={isEmbedOpen}
          onOpenChange={(open) => {
            setEmbedOpen(open);
            if (!open) {
              setEmbedDialogLink(null);
            }
          }}
          linkName={embedDialogLink.name}
          embedViewerUrl={resolveEmbedUrl(embedDialogLink)}
          enableEmbed={embedDialogLink.enableEmbed}
        />
      )}
      {editingLink && (
        <CreateLinkSheet
          isOpen={isEditOpen}
          onClose={handleEditClose}
          onSuccess={handleSuccess}
          documentId={documentId}
          dataRoomId={dataRoomId}
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          linkPresets={linkPresets}
          agreements={agreements}
          linkId={editingLink.id}
          mode="edit"
          documentDownloadOnly={documentDownloadOnly}
          documentType={documentType}
          fileRequestMode={fileRequestMode}
          advGate={advGate}
        />
      )}
      {dataRoomId && indexDialogLink && (
        <GenerateIndexDialog
          isOpen={isIndexOpen}
          onOpenChange={(open: boolean) => {
            setIndexOpen(open);
            if (!open) {
              setIndexDialogLink(null);
            }
          }}
          organizationSlug={organizationSlug}
          dataroomId={dataRoomId}
          linkId={indexDialogLink.id}
        />
      )}
      {dataRoomId && permissionsLink && (
        <>
          <UnsavedChangesDialog
            isOpen={confirmPermsClose}
            onOpenChange={setConfirmPermsClose}
            onDiscard={() => {
              setConfirmPermsClose(false);
              setIsPermissionsOpen(false);
              hasPendingPermChangesRef.current = false;
              setScrollToNewFiles(false);
              setPermissionsLink(null);
            }}
            onCancel={() => setConfirmPermsClose(false)}
            description={t`You have unsaved permission changes. Are you sure you want to discard these changes and close the permissions sidebar?`}
          />
          <Sheet
            open={isPermissionsOpen}
            onOpenChange={(open: boolean) => {
              if (!open) {
                if (hasPendingPermChangesRef.current) {
                  setConfirmPermsClose(true);
                } else {
                  setIsPermissionsOpen(false);
                  setScrollToNewFiles(false);
                  setPermissionsLink(null);
                }
              } else {
                setIsPermissionsOpen(true);
              }
            }}
          >
            <ResizableSheetContent
              side="right"
              storageKey="link-permissions-sheet-width"
              defaultWidth={720}
              minWidth={420}
              className="flex w-full flex-col gap-0"
              onInteractOutside={(e) => {
                if (hasPendingPermChangesRef.current) {
                  e.preventDefault();
                  setConfirmPermsClose(true);
                }
              }}
              onEscapeKeyDown={(e) => {
                if (hasPendingPermChangesRef.current) {
                  e.preventDefault();
                  setConfirmPermsClose(true);
                }
              }}
            >
              <SheetHeader>
                <SheetTitle>{t`File Permissions`}</SheetTitle>
                <SheetDescription>
                  {t`Set view and download permissions for folders and documents in this link. Default view is enabled for all items.`}
                </SheetDescription>
              </SheetHeader>
              <SheetBody>
                <LinkPermissionsSidebar
                  key={`${permissionsLink.id}-${scrollToNewFiles ? "nf" : "fp"}`}
                  linkId={permissionsLink.id}
                  dataRoomId={dataRoomId}
                  organizationSlug={organizationSlug}
                  organizationId={organizationId}
                  initialFocusSection={
                    scrollToNewFiles ? "newFiles" : undefined
                  }
                  onPendingChangesChange={(pending) => {
                    hasPendingPermChangesRef.current = pending;
                  }}
                  onSaved={() => {
                    hasPendingPermChangesRef.current = false;
                    setIsPermissionsOpen(false);
                    setScrollToNewFiles(false);
                    setPermissionsLink(null);
                  }}
                />
              </SheetBody>
            </ResizableSheetContent>
          </Sheet>
        </>
      )}
      <ArchiveLinkDialog
        isOpen={isBulkArchiveOpen}
        onClose={handleBulkArchiveClose}
        onConfirm={async () => {
          if (bulkArchiveLinks.length === 0) {
            return { success: false, error: t`No links selected` };
          }
          return { success: true };
        }}
        linkName={
          bulkArchiveLinks.length === 1
            ? bulkArchiveLinks[0]?.name || null
            : `${bulkArchiveLinks.length} links`
        }
        isArchiving={!isArchivedView}
        onSuccess={handleBulkArchiveConfirm}
      />
      <AssignTagsDialogHost
        session={assignTagsFlow.session}
        tagOptions={assignTagsFlow.tagOptions}
        handleCreateTag={assignTagsFlow.handleCreateTag}
        isAssignTagsPending={assignTagsFlow.isAssignTagsPending}
        onClose={assignTagsFlow.close}
        saveTagIdsMany={assignTagsFlow.saveTagIdsMany}
        onAfterSave={handleSuccess}
        onClearSelection={() => table.resetRowSelection()}
        LimitDialog={assignTagsFlow.LimitDialog}
      />
      <SendInviteDialog
        open={sendInvitationLink !== null}
        onOpenChange={(open) => {
          if (!open) setSendInvitationLink(null);
        }}
        link={sendInvitationLink}
        organizationId={organizationId}
        organizationName={organization?.name ?? organizationSlug}
        organizationSlug={organizationSlug}
        onSuccess={handleSuccess}
      />
      <ChangeDocDialog
        link={retargetLink}
        organizationSlug={organizationSlug}
        organizationId={organizationId}
        open={retargetLink !== null}
        onOpenChange={(open) => {
          if (!open) setRetargetLink(null);
        }}
      />
      {shared == null ? owned.LimitDialog : null}
      {(fileRequestMode || documentId || dataRoomId) && (
        <BulkLinksSheet
          isOpen={isBulkOpen}
          onOpenChange={setBulkOpen}
          organizationId={organizationId}
          organizationSlug={organizationSlug}
          resourceName={
            resourceName ?? (fileRequestMode ? t`Collect links` : t`Links`)
          }
          documentId={documentId}
          dataRoomId={dataRoomId}
          groupId={groupId}
          documentDownloadOnly={documentDownloadOnly}
          documentType={documentType}
          linkPresets={linkPresets}
          fileRequestMode={fileRequestMode}
        />
      )}
    </>
  );
}
