"use client";

import { Plural, Trans, useLingui } from "@lingui/react/macro";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";
import { DeleteDialog } from "@/components/common/DeleteDialog";
import type { Link } from "@/features/links";
import type {
  LinkInvitationCampaignRow,
  LinkInviteRecipientRow,
} from "@/features/sharing/shared/invitations/clientTypes";

import { SendInviteDialog } from "./SendInviteDialog";
import type { useInviteDialogs } from "./useInviteDialogs";

type ActionResult = Promise<{ success: boolean }>;
type DeleteResult = Promise<{ success: boolean; error?: string | undefined }>;

export function InviteTabDialogs({
  dialogs,
  pendingCampaigns,
  historyCampaigns,
  recipients,
  campaignActionId,
  busyRecipientId,
  handleRevoke,
  handleResend,
  remind,
  launchCampaign,
  cancelCampaign,
  retryCampaign,
  confirmDeleteCampaign,
  confirmDeleteRecipient,
  link,
  organizationId,
  organizationName,
  organizationSlug,
  onSuccess,
}: {
  dialogs: ReturnType<typeof useInviteDialogs>;
  pendingCampaigns: LinkInvitationCampaignRow[];
  historyCampaigns: LinkInvitationCampaignRow[];
  recipients: LinkInviteRecipientRow[];
  campaignActionId: string | null;
  busyRecipientId: string | null;
  handleRevoke: (recipientId: string) => ActionResult;
  handleResend: (recipientId: string) => ActionResult;
  remind: (recipientId: string) => ActionResult;
  launchCampaign: (campaignId: string) => ActionResult;
  cancelCampaign: (campaignId: string) => ActionResult;
  retryCampaign: (campaignId: string) => ActionResult;
  confirmDeleteCampaign: () => DeleteResult;
  confirmDeleteRecipient: () => DeleteResult;
  link: Link;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  onSuccess: () => void;
}) {
  const { t } = useLingui();
  const {
    retryCampaignId,
    setRetryCampaignId,
    deleteCampaignId,
    setDeleteCampaignId,
    deleteRecipientId,
    setDeleteRecipientId,
    pendingAction,
    setPendingAction,
    launchCampaignId,
    setLaunchCampaignId,
    cancelCampaignId,
    setCancelCampaignId,
    editCampaignId,
    setEditCampaignId,
    duplicateCampaignId,
    setDuplicateCampaignId,
    isSendOpen,
    setSendOpen,
  } = dialogs;

  const allCampaigns = [...pendingCampaigns, ...historyCampaigns];

  const retryTarget = retryCampaignId
    ? historyCampaigns.find((campaign) => campaign.id === retryCampaignId)
    : null;
  const campaignToDelete = deleteCampaignId
    ? allCampaigns.find((campaign) => campaign.id === deleteCampaignId)
    : null;

  const recipientToDelete = deleteRecipientId
    ? recipients.find((recipient) => recipient.id === deleteRecipientId)
    : null;
  const campaignToLaunch = launchCampaignId
    ? pendingCampaigns.find((campaign) => campaign.id === launchCampaignId)
    : null;
  const campaignToCancel = cancelCampaignId
    ? pendingCampaigns.find((campaign) => campaign.id === cancelCampaignId)
    : null;

  const revokeActionEmail =
    pendingAction?.kind === "revoke" ? pendingAction.email : null;
  const resendActionEmail =
    pendingAction?.kind === "resend" ? pendingAction.email : null;
  const remindActionEmail =
    pendingAction?.kind === "remind" ? pendingAction.email : null;
  const deletedRecipientCount = campaignToDelete?.recipientCount;
  const deleteRecipientEmail = recipientToDelete?.recipientEmail;

  return (
    <>
      <ConfirmAlertDialog
        open={pendingAction?.kind === "revoke"}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
        title={t`Revoke access`}
        description={
          revokeActionEmail ? (
            <Trans>
              Revoke access for {revokeActionEmail}? Their personal invite link
              will stop working immediately.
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
          void handleRevoke(pendingAction.recipientId).then((result) => {
            if (result.success) setPendingAction(null);
          });
        }}
      />

      <ConfirmAlertDialog
        open={pendingAction?.kind === "resend"}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
        title={t`Resend invitation`}
        description={
          resendActionEmail ? (
            <Trans>Send another invitation email to {resendActionEmail}?</Trans>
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
          void handleResend(pendingAction.recipientId).then((result) => {
            if (result.success) setPendingAction(null);
          });
        }}
      />

      <ConfirmAlertDialog
        open={pendingAction?.kind === "remind"}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
        title={t`Send reminder`}
        description={
          remindActionEmail ? (
            <Trans>
              Send a reminder email to {remindActionEmail}? They have not opened
              this content yet.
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
          void remind(pendingAction.recipientId).then((result) => {
            if (result.success) setPendingAction(null);
          });
        }}
      />

      <ConfirmAlertDialog
        open={campaignToLaunch !== null}
        onOpenChange={(open) => {
          if (!open) setLaunchCampaignId(null);
        }}
        title={t`Send invitations`}
        description={
          campaignToLaunch ? (
            <Plural
              value={campaignToLaunch.recipientCount}
              one="Send this invitation campaign to # recipient now?"
              other="Send this invitation campaign to # recipients now?"
            />
          ) : (
            ""
          )
        }
        confirmLabel={t`Send now`}
        confirmLoading={campaignActionId === campaignToLaunch?.id}
        onConfirm={() => {
          if (!campaignToLaunch) return;
          void launchCampaign(campaignToLaunch.id).then((result) => {
            if (result.success) setLaunchCampaignId(null);
          });
        }}
      />

      <ConfirmAlertDialog
        open={campaignToCancel !== null}
        onOpenChange={(open) => {
          if (!open) setCancelCampaignId(null);
        }}
        title={t`Cancel campaign`}
        description={
          campaignToCancel?.status === "SCHEDULED" ? (
            <Trans>
              Cancel this scheduled invitation campaign? It will not be sent.
            </Trans>
          ) : campaignToCancel ? (
            <Trans>
              Cancel this draft invitation campaign? It will not be sent.
            </Trans>
          ) : (
            ""
          )
        }
        confirmLabel={t`Cancel campaign`}
        destructive
        confirmLoading={campaignActionId === campaignToCancel?.id}
        onConfirm={() => {
          if (!campaignToCancel) return;
          void cancelCampaign(campaignToCancel.id).then((result) => {
            if (result.success) setCancelCampaignId(null);
          });
        }}
      />

      <ConfirmAlertDialog
        open={retryTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRetryCampaignId(null);
        }}
        title={t`Retry failed deliveries`}
        description={
          retryTarget ? (
            <Plural
              value={retryTarget.pendingRecipientCount}
              one="Resend invitations to # recipient whose emails failed to deliver?"
              other="Resend invitations to # recipients whose emails failed to deliver?"
            />
          ) : (
            ""
          )
        }
        confirmLabel={t`Retry`}
        confirmLoading={campaignActionId === retryTarget?.id}
        onConfirm={() => {
          if (!retryTarget) return;
          void retryCampaign(retryTarget.id).then((result) => {
            if (result.success) setRetryCampaignId(null);
          });
        }}
      />

      <DeleteDialog
        isOpen={campaignToDelete !== null}
        onClose={() => setDeleteCampaignId(null)}
        title={t`Delete campaign`}
        description={
          deletedRecipientCount != null
            ? t`Permanently delete this invitation campaign and all ${deletedRecipientCount} recipient records? Personal invite links will be deactivated. This action cannot be undone.`
            : ""
        }
        confirmText={t`Type "delete" to confirm.`}
        confirmWord={t`delete`}
        confirmLabel={t`Delete campaign`}
        onConfirm={confirmDeleteCampaign}
      />

      <DeleteDialog
        isOpen={recipientToDelete !== null}
        onClose={() => setDeleteRecipientId(null)}
        title={t`Delete invitation record`}
        description={
          deleteRecipientEmail
            ? t`Remove ${deleteRecipientEmail} from this link's invitation history? Their personal invite link will be deactivated if one exists. This action cannot be undone.`
            : ""
        }
        confirmText={t`Type "delete" to confirm.`}
        confirmWord={t`delete`}
        confirmLabel={t`Delete`}
        onConfirm={confirmDeleteRecipient}
      />

      <SendInviteDialog
        open={
          isSendOpen || editCampaignId !== null || duplicateCampaignId !== null
        }
        onOpenChange={(open) => {
          if (!open) {
            setSendOpen(false);
            setEditCampaignId(null);
            setDuplicateCampaignId(null);
          }
        }}
        link={link}
        organizationId={organizationId}
        organizationName={organizationName}
        organizationSlug={organizationSlug}
        editCampaignId={editCampaignId}
        duplicateFromCampaignId={duplicateCampaignId}
        onSuccess={onSuccess}
      />
    </>
  );
}
