"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { ArrowLeft, FilePlus } from "@hvelv/ui/components/icons";

import { InlineEditableText } from "@/components/common/InlineEditableText";
import { lockIcon, useAdvancedGate } from "@/features/billing";
import { LinkedRoomsDialog } from "@/features/datarooms";
import { DocumentPlacementBar } from "@/features/documents/components/document-detail/components/DocumentPlacementBar";
import { DownloadOnlyBadge } from "@/features/documents/components/document-detail/components/DownloadOnlyBadge";
import { DocumentOptionsMenu } from "@/features/documents/components/options/DocumentOptionsMenu";
import { DocProgressSpin } from "@/features/documents/components/preview/DocProgressSpin";
import { CreateLinkButton } from "@/features/links";
import { useOrgIdentity } from "@/features/organization";
import { InlineAttachedTags } from "@/features/tags";
import { documentBackUrl } from "@/lib/utils/routes/dataroomRoutes";

import type { useDocumentDetailPage } from "./useDocumentDetailPage";

// Version upload pulls in Uppy/Tus; load it only on the document page.
const AddVersionButton = dynamic(
  () =>
    import("@/features/documents/components/versions/components/AddVersionButton").then(
      (mod) => mod.AddVersionButton,
    ),
  { ssr: false },
);

interface DocumentDetailHeaderProps {
  page: ReturnType<typeof useDocumentDetailPage>;
  document: NonNullable<ReturnType<typeof useDocumentDetailPage>["document"]>;
  organizationSlug: string;
  organizationId: string;
  roomScopeId?: string | undefined;
}

export function DocumentDetailHeader({
  page,
  document,
  organizationSlug,
  organizationId,
  roomScopeId,
}: DocumentDetailHeaderProps) {
  const { t } = useLingui();
  const router = useRouter();
  const visibleDatarooms = roomScopeId
    ? document.datarooms.filter((room) => room.id === roomScopeId)
    : document.datarooms;
  const {
    isRenaming,
    saveDocumentName,
    isAgreement,
    isArchived,
    setIsReplaceAgreementOpen,
    documentDisplayTags,
    handleFilterByTag,
    handleOpenAssignTags,
    startRename,
    handleSetLibraryVisible,
    handleTrash,
    linkedRooms,
    closeLinkedRooms,
    trashLimitDialog,
    linkPresets,
    agreements,
    advGate,
    dataroomScopeId,
    refetchDocument,
    setIsRenaming,
  } = page;
  const { can } = useOrgIdentity();
  const ndaGate = useAdvancedGate(organizationSlug, "oneClickNda");
  // Same gates as the agreements table row actions: managing a version is
  // agreements:manage + library:versions, and the NDA feature must be on.
  const canManageAgreementVersions = can("admin") && can("member");
  const showAgreementVersionActions =
    isAgreement && !isArchived && canManageAgreementVersions;
  const agreementVersionsDisabled = !ndaGate.dataReady;

  return (
    <div className="flex w-full min-w-0 flex-col gap-1">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-[min(100%,12rem)] items-center gap-2">
          {(document.processing?.shouldShow || document.processing?.failed) && (
            <DocProgressSpin
              versionId={document.processing.versionId}
              organizationId={organizationId}
              size="md"
              failed={document.processing.failed}
              failedTerminal={document.processing.failedTerminal}
              onDone={() => {
                void refetchDocument();
              }}
            />
          )}
          {roomScopeId && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="-ml-1 shrink-0"
              icon={<ArrowLeft className="size-4" />}
              aria-label={t`Go back`}
              tooltip={t`Go back`}
              onClick={() => {
                const backUrl = documentBackUrl(organizationSlug, roomScopeId);
                if (backUrl) router.push(backUrl);
              }}
            />
          )}
          <InlineEditableText
            value={document.name}
            editing={isRenaming}
            onEditingChange={setIsRenaming}
            ariaLabel={t`Rename document`}
            placeholder={t`Document name`}
            className="min-w-0"
            buttonClassName="px-1 py-0.5 text-base leading-snug sm:text-xl sm:leading-normal"
            textClassName="line-clamp-2 break-words"
            inputClassName="h-8 w-full max-w-md"
            editIconClassName="h-4 w-4"
            onCommit={saveDocumentName}
          />
        </div>
        <div className="ml-auto flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
          {isAgreement ? (
            showAgreementVersionActions ? (
              <>
                <Button
                  onClick={() =>
                    ndaGate.guard(() => setIsReplaceAgreementOpen(true))
                  }
                  disabled={agreementVersionsDisabled}
                  variant="secondary"
                  size="icon"
                  icon={lockIcon(
                    ndaGate.locked,
                    <FilePlus className="h-4 w-4" />,
                  )}
                  aria-label={t`Add Version`}
                  tooltip={t`Add Version`}
                  className="sm:hidden"
                />
                <Button
                  onClick={() =>
                    ndaGate.guard(() => setIsReplaceAgreementOpen(true))
                  }
                  disabled={agreementVersionsDisabled}
                  variant="secondary"
                  icon={lockIcon(
                    ndaGate.locked,
                    <FilePlus className="h-4 w-4" />,
                  )}
                  text={t`Add Version`}
                  className="hidden sm:inline-flex"
                />
              </>
            ) : null
          ) : (
            <AddVersionButton
              documentId={document.id}
              organizationSlug={organizationSlug}
              documentContentType={document.contentType}
              documentType={document.type}
              appearance="responsive"
            />
          )}
          {!roomScopeId && (
            <CreateLinkButton
              documentId={document.id}
              organizationSlug={organizationSlug}
              organizationId={organizationId}
              linkPresets={linkPresets}
              agreements={agreements}
              resourceName={document.name}
              documentType={document.type}
              documentDownloadOnly={document.downloadOnly}
              documentViewOrientation={document.viewOrientation}
              advGate={advGate}
            />
          )}
          <DocumentOptionsMenu
            documentId={document.id}
            documentName={document.name}
            type={document.type}
            contentType={document.contentType}
            fileSize={document.fileSize}
            downloadOnly={document.downloadOnly}
            viewOrientation={document.viewOrientation}
            organizationSlug={organizationSlug}
            organizationId={organizationId}
            dataroomId={dataroomScopeId}
            isAgreement={isAgreement}
            libraryVisible={document.libraryVisible}
            hasRoomJunction={visibleDatarooms.length > 0}
            onDocumentUpdate={() => void refetchDocument()}
            onRename={startRename}
            onAssignTags={handleOpenAssignTags}
            onSetLibraryVisible={handleSetLibraryVisible}
            onTrash={handleTrash}
          />
          {trashLimitDialog}
          {ndaGate.LimitDialog}
          {linkedRooms && (
            <LinkedRoomsDialog
              isOpen
              onOpenChange={(open) => {
                if (!open) closeLinkedRooms();
              }}
              title={linkedRooms.title}
              description={linkedRooms.description}
              datarooms={linkedRooms.datarooms}
              organizationSlug={organizationSlug}
            />
          )}
        </div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
        <DocumentPlacementBar
          documentId={document.id}
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          datarooms={visibleDatarooms}
          libraryVisible={document.libraryVisible}
          activeDataroomId={dataroomScopeId}
          refetchDocument={refetchDocument}
          inline
        />
        {visibleDatarooms.length > 0 && (
          <span className="bg-border h-3 w-px shrink-0" aria-hidden />
        )}
        <InlineAttachedTags
          tags={documentDisplayTags}
          onToggle={handleFilterByTag}
          onAssignTags={handleOpenAssignTags}
        />
        {isAgreement && (
          <>
            <Badge variant="outline" size="xs">
              <Trans>Agreement</Trans>
            </Badge>
            {isArchived && (
              <Badge variant="outline" size="xs">
                <Trans>Archived</Trans>
              </Badge>
            )}
          </>
        )}
        <DownloadOnlyBadge
          downloadOnly={document.downloadOnly}
          type={document.type}
          contentType={document.contentType}
          fileSize={document.fileSize}
        />
      </div>
    </div>
  );
}
