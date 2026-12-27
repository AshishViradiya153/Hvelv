"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";
import { DeleteDialog } from "@/components/common/DeleteDialog";

import type { InviteRow, PendingAction } from "./useInviteTimeline";

interface InviteTimelineDialogsProps {
  viewerEmail: string;
  pendingAction: PendingAction | null;
  onPendingActionChange: (action: PendingAction | null) => void;
  busyRecipientId: string | null;
  recipientToDelete: InviteRow | null | undefined;
  onRecipientToDeleteChange: (id: string | null) => void;
  onRevoke: (recipientId: string) => Promise<unknown>;
  onRemind: (recipientId: string) => Promise<unknown>;
  onResend: (recipientId: string) => Promise<unknown>;
  onConfirmDelete: () => Promise<{
    success: boolean;
    error?: string | undefined;
  }>;
  limitDialog: React.ReactNode;
}

export function Dialogs({
  viewerEmail,
  pendingAction,
  onPendingActionChange,
  busyRecipientId,
  recipientToDelete,
  onRecipientToDeleteChange,
  onRevoke,
  onRemind,
  onResend,
  onConfirmDelete,
  limitDialog,
}: InviteTimelineDialogsProps) {
  const { t } = useLingui();
  const confirmContentName = pendingAction?.contentName ?? "";
  const deleteContentName = recipientToDelete?.campaign.link.contentName ?? "";

  return (
    <>
      <ConfirmAlertDialog
        open={pendingAction?.kind === "revoke"}
        onOpenChange={(open) => {
          if (!open) onPendingActionChange(null);
        }}
        title={t`Revoke access`}
        description={
          pendingAction?.kind === "revoke" ? (
            <Trans>
              Revoke {viewerEmail}&apos;s access to &quot;{confirmContentName}
              &quot;? Their personal invite link will stop working immediately.
            </Trans>
          ) : (
            ""
          )
        }
        confirmLabel={t`Revoke access`}
        destructive
        confirmLoading={
          pendingAction?.kind === "revoke" &&
          busyRecipientId === pendingAction.recipientId
        }
        onConfirm={() => {
          if (pendingAction?.kind !== "revoke") return;
          void onRevoke(pendingAction.recipientId).then(() => {
            onPendingActionChange(null);
          });
        }}
      />

      <ConfirmAlertDialog
        open={pendingAction?.kind === "remind"}
        onOpenChange={(open) => {
          if (!open) onPendingActionChange(null);
        }}
        title={t`Send reminder`}
        description={
          pendingAction?.kind === "remind" ? (
            <Trans>
              Send a reminder email to {viewerEmail} for &quot;
              {confirmContentName}&quot;?
            </Trans>
          ) : (
            ""
          )
        }
        confirmLabel={t`Send reminder`}
        confirmLoading={
          pendingAction?.kind === "remind" &&
          busyRecipientId === pendingAction.recipientId
        }
        onConfirm={() => {
          if (pendingAction?.kind !== "remind") return;
          void onRemind(pendingAction.recipientId).then(() => {
            onPendingActionChange(null);
          });
        }}
      />

      <ConfirmAlertDialog
        open={pendingAction?.kind === "resend"}
        onOpenChange={(open) => {
          if (!open) onPendingActionChange(null);
        }}
        title={t`Resend invitation`}
        description={
          pendingAction?.kind === "resend" ? (
            <Trans>
              Send another invitation email to {viewerEmail} for &quot;
              {confirmContentName}&quot;?
            </Trans>
          ) : (
            ""
          )
        }
        confirmLabel={t`Resend`}
        confirmLoading={
          pendingAction?.kind === "resend" &&
          busyRecipientId === pendingAction.recipientId
        }
        onConfirm={() => {
          if (pendingAction?.kind !== "resend") return;
          void onResend(pendingAction.recipientId).then(() => {
            onPendingActionChange(null);
          });
        }}
      />

      <DeleteDialog
        isOpen={recipientToDelete !== null}
        onClose={() => onRecipientToDeleteChange(null)}
        title={t`Delete invitation record`}
        description={
          recipientToDelete
            ? t`Remove ${viewerEmail}'s invitation to "${deleteContentName}"? Their personal invite link will be deactivated if one exists. This action cannot be undone.`
            : ""
        }
        confirmText={t`Type "delete" to confirm.`}
        confirmWord={t`delete`}
        confirmLabel={t`Delete`}
        onConfirm={onConfirmDelete}
      />
      {limitDialog}
    </>
  );
}
