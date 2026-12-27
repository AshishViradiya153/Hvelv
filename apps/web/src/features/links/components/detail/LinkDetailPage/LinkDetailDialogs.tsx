"use client";

import { LinkPermissionsSheet } from "@/features/links/components/dialogs/LinkPermissionsSheet";
import { SendInviteDialog } from "@/features/sharing";
import { AssignTagsDialogHost } from "@/features/tags";

import type { useLinkDetailPage } from "./useLinkDetailPage";

interface LinkDetailDialogsProps {
  page: ReturnType<typeof useLinkDetailPage>;
}

export function LinkDetailDialogs({ page }: LinkDetailDialogsProps) {
  const {
    organizationSlug,
    organization,
    link,
    advGate,
    isInviteOpen,
    setIsInviteOpen,
    isPermissionsOpen,
    setIsPermissionsOpen,
    confirmPermsClose,
    setConfirmPermsClose,
    hasPendingPermChangesRef,
    refresh,
    assignTagsFlow,
    isDataroomLink,
  } = page;

  if (!organization || !link) return null;

  const closePermissions = () => {
    setConfirmPermsClose(false);
    setIsPermissionsOpen(false);
    hasPendingPermChangesRef.current = false;
  };

  return (
    <>
      {isInviteOpen ? (
        <SendInviteDialog
          open={isInviteOpen}
          onOpenChange={setIsInviteOpen}
          link={link}
          organizationId={organization.id}
          organizationName={organization.name}
          organizationSlug={organizationSlug}
          contentName={link.document?.name ?? link.dataroom?.name ?? undefined}
          onSuccess={() => {
            void refresh();
          }}
        />
      ) : null}

      {isDataroomLink && link.dataRoomId && isPermissionsOpen ? (
        <LinkPermissionsSheet
          isOpen={isPermissionsOpen}
          showCloseDialog={confirmPermsClose}
          onOpenChange={(open) => {
            if (!open) {
              if (hasPendingPermChangesRef.current) {
                setConfirmPermsClose(true);
                return;
              }
              closePermissions();
              return;
            }
            setIsPermissionsOpen(true);
          }}
          onCloseDialogOpenChange={setConfirmPermsClose}
          onDiscard={closePermissions}
          onCancelCloseDialog={() => setConfirmPermsClose(false)}
          guardDismiss={(e) => {
            if (hasPendingPermChangesRef.current) {
              e.preventDefault();
              setConfirmPermsClose(true);
            }
          }}
          linkId={link.id}
          dataRoomId={link.dataRoomId}
          organizationSlug={organizationSlug}
          organizationId={organization.id}
          onPendingChangesChange={(pending) => {
            hasPendingPermChangesRef.current = pending;
          }}
          onSaved={() => {
            closePermissions();
            void refresh();
          }}
        />
      ) : null}

      <AssignTagsDialogHost
        session={assignTagsFlow.session}
        tagOptions={assignTagsFlow.tagOptions}
        handleCreateTag={assignTagsFlow.handleCreateTag}
        isAssignTagsPending={assignTagsFlow.isAssignTagsPending}
        onClose={assignTagsFlow.close}
        saveTagIdsMany={assignTagsFlow.saveTagIdsMany}
        onAfterSave={async () => {
          await refresh();
        }}
        LimitDialog={assignTagsFlow.LimitDialog}
      />
      {advGate.LimitDialog}
    </>
  );
}
