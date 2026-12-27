"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { useAdvancedGate } from "@/features/billing";
import { useRecipientActions } from "@/features/sharing/components/invitations/useRecipientActions";
import { useRecipientLabels } from "@/features/sharing/components/invitations/useRecipientStatusLabels";
import useViewerInvitations from "@/features/sharing/hooks/access/useViewerInvitations";
import type { ViewerInvitationRowView } from "@/features/sharing/shared/invitations/clientTypes";
import { deleteInviteRecipient } from "@/lib/actions/linkInvite";

export type PendingAction = {
  kind: "revoke" | "resend" | "remind";
  recipientId: string;
  contentName: string;
};

export type InviteRow = ViewerInvitationRowView;

interface InviteTimelineOptions {
  organizationSlug: string;
  organizationId: string;
  viewerId: string;
}

export function useInviteTimeline({
  organizationSlug,
  organizationId,
  viewerId,
}: InviteTimelineOptions) {
  const { t } = useLingui();
  const inviteGate = useAdvancedGate(organizationSlug, "emailInvites");
  const recipientStatusLabels = useRecipientLabels();
  const [pendingAction, setPendingAction] =
    React.useState<PendingAction | null>(null);
  const [deleteRecipientId, setDeleteRecipientId] = React.useState<
    string | null
  >(null);

  const { invitations, isPending, error, refetch } = useViewerInvitations({
    organizationSlug,
    organizationId,
    viewerId,
  });

  const refresh = React.useCallback(() => {
    void refetch();
  }, [refetch]);

  const {
    resend: handleResend,
    revoke: handleRevoke,
    remind: handleRemind,
    busyRecipientId,
  } = useRecipientActions({
    organizationId,
    onSuccess: refresh,
  });

  const confirmDelete = React.useCallback(async (): Promise<{
    success: boolean;
    error?: string | undefined;
  }> => {
    if (!deleteRecipientId) {
      return { success: false, error: t`Invitation not found` };
    }

    try {
      const result = await deleteInviteRecipient({
        recipientId: deleteRecipientId,
        organizationId,
      });
      if (!result.success) {
        return { success: false, error: result.error };
      }
      setDeleteRecipientId(null);
      void refetch();
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : t`Delete failed`,
      };
    }
  }, [deleteRecipientId, organizationId, refetch, t]);

  const recipientToDelete = deleteRecipientId
    ? invitations.find((invitation) => invitation.id === deleteRecipientId)
    : null;

  return {
    t,
    invitations,
    isPending,
    error,
    refetch,
    inviteGate,
    recipientStatusLabels,
    pendingAction,
    setPendingAction,
    deleteRecipientId,
    setDeleteRecipientId,
    recipientToDelete,
    busyRecipientId,
    handleResend,
    handleRevoke,
    handleRemind,
    confirmDelete,
  };
}
