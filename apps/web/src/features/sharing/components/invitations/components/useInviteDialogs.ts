"use client";

import * as React from "react";

export type PendingAction = {
  kind: "revoke" | "resend" | "remind";
  recipientId: string;
  email: string;
};

export function useInviteDialogs() {
  const [retryCampaignId, setRetryCampaignId] = React.useState<string | null>(
    null,
  );
  const [deleteCampaignId, setDeleteCampaignId] = React.useState<string | null>(
    null,
  );
  const [deleteRecipientId, setDeleteRecipientId] = React.useState<
    string | null
  >(null);
  const [pendingAction, setPendingAction] =
    React.useState<PendingAction | null>(null);
  const [launchCampaignId, setLaunchCampaignId] = React.useState<string | null>(
    null,
  );
  const [cancelCampaignId, setCancelCampaignId] = React.useState<string | null>(
    null,
  );
  const [editCampaignId, setEditCampaignId] = React.useState<string | null>(
    null,
  );
  const [duplicateCampaignId, setDuplicateCampaignId] = React.useState<
    string | null
  >(null);
  const [isSendOpen, setSendOpen] = React.useState(false);

  return {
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
  };
}
