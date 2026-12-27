"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import type { InviteCampaignStatus } from "@hvelv/db/enums";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import {
  MailPlus,
  Pencil,
  RotateCcw,
  Send,
  Trash2,
  X,
} from "@hvelv/ui/components/icons";

import {
  canDeleteCampaign,
  canDuplicateCampaign,
  canEditCampaign,
  canRetry,
} from "@/features/sharing/shared/invitations/shared.ts";
import { linkInvitationUiMessages } from "@/features/sharing/shared/invitations/templates/template.ts";

type CampaignActionRow = {
  id: string;
  status: InviteCampaignStatus;
  pendingRecipientCount: number;
  updatedAt?: string | null | undefined;
};

interface CampaignActionsProps {
  campaign: CampaignActionRow;
  variant: "pending" | "history";
  isBusy: boolean;
  onEdit?: ((campaignId: string) => void) | undefined;
  onLaunch?: ((campaignId: string) => void) | undefined;
  onCancel?: ((campaignId: string) => void) | undefined;
  onRetry?: ((campaignId: string) => void) | undefined;
  onDuplicate?: ((campaignId: string) => void) | undefined;
  onDelete?: ((campaignId: string) => void) | undefined;
}

export function CampaignActions({
  campaign,
  variant,
  isBusy,
  onEdit,
  onLaunch,
  onCancel,
  onRetry,
  onDuplicate,
  onDelete,
}: CampaignActionsProps) {
  const { i18n, t } = useLingui();
  const translateMessage = msgTr(i18n);
  const showEdit =
    variant === "pending" && onEdit && canEditCampaign(campaign.status);
  const showLaunch = variant === "pending" && onLaunch;
  const showCancel = variant === "pending" && onCancel;
  const showRetry =
    variant === "history" &&
    onRetry &&
    canRetry(
      campaign.status,
      campaign.pendingRecipientCount,
      campaign.updatedAt,
    );
  const showDuplicate =
    variant === "history" &&
    onDuplicate &&
    canDuplicateCampaign(campaign.status);
  const showDelete =
    onDelete && canDeleteCampaign(campaign.status, campaign.updatedAt);

  if (
    !showEdit &&
    !showLaunch &&
    !showCancel &&
    !showRetry &&
    !showDuplicate &&
    !showDelete
  ) {
    return null;
  }

  const retryLabel = translateMessage(
    linkInvitationUiMessages.retryFailuresButton,
    { count: campaign.pendingRecipientCount },
  );

  return (
    <div className="flex justify-end">
      <div className="flex items-center gap-1">
        {showLaunch ? (
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={isBusy}
            tooltip={t`Send now`}
            onClick={() => onLaunch(campaign.id)}
            icon={<Send className="h-4 w-4" />}
          />
        ) : null}
        {showEdit ? (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={isBusy}
            tooltip={t`Edit`}
            onClick={() => onEdit(campaign.id)}
            icon={<Pencil className="h-4 w-4" />}
          />
        ) : null}
        {showDuplicate ? (
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={isBusy}
            tooltip={t`Send again`}
            onClick={() => onDuplicate(campaign.id)}
            icon={<MailPlus className="h-4 w-4" />}
          />
        ) : null}
        {showRetry ? (
          <Button
            variant="ghost-destructive-subtle"
            size="icon"
            className="border-destructive/30 h-8 w-8"
            disabled={isBusy}
            tooltip={retryLabel}
            onClick={() => onRetry(campaign.id)}
            icon={<RotateCcw className="h-4 w-4" />}
          />
        ) : null}
        {showCancel ? (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={isBusy}
            tooltip={t`Cancel`}
            onClick={() => onCancel(campaign.id)}
            icon={<X className="h-4 w-4" />}
          />
        ) : null}
        {showDelete ? (
          <Button
            variant="ghost-destructive"
            size="icon"
            className="h-8 w-8"
            disabled={isBusy}
            tooltip={t`Delete`}
            onClick={() => onDelete(campaign.id)}
            icon={<Trash2 className="h-4 w-4" />}
          />
        ) : null}
      </div>
    </div>
  );
}
