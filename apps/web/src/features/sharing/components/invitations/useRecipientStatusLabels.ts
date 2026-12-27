"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import type {
  InvitationRecipientStatus,
  InviteCampaignStatus,
} from "@hvelv/db/enums";

import {
  isFailedDelivery,
  STATUS_FILTERS,
} from "@/features/sharing/shared/invitations/shared.ts";

type RecipientStatus = (typeof STATUS_FILTERS)[number];

export type RecipientStatusLabels = Record<RecipientStatus, string> & {
  sending: string;
  failed: string;
};

export function useRecipientLabels(): RecipientStatusLabels {
  const { t } = useLingui();

  return React.useMemo(
    () => ({
      PENDING: t`Pending`,
      SENT: t`Sent`,
      CLICKED: t`Clicked`,
      VIEWED: t`Viewed`,
      UPLOADED: t`Uploaded`,
      REVOKED: t`Revoked`,
      EXPIRED: t`Expired`,
      sending: t`Sending`,
      failed: t`Failed`,
    }),
    [t],
  );
}

export function recipientStatusLabel(
  status: InvitationRecipientStatus,
  campaignStatus: InviteCampaignStatus,
  labels: RecipientStatusLabels,
): string {
  if (status !== "PENDING") {
    const label = labels[status as RecipientStatus] as string | undefined;
    return label ?? status;
  }
  if (campaignStatus === "SENDING") return labels.sending;
  if (isFailedDelivery(status, campaignStatus)) return labels.failed;
  return labels.PENDING;
}

export function recipientStatusFilters(labels: RecipientStatusLabels) {
  return STATUS_FILTERS.map((value) => ({
    label: labels[value],
    value,
  }));
}
