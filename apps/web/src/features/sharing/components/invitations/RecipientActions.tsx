"use client";

import { useLingui } from "@lingui/react/macro";

import type {
  InvitationRecipientStatus,
  InviteCampaignStatus,
} from "@hvelv/db/enums";
import { Button } from "@hvelv/ui/components/button";
import { Bell, RotateCcw, ShieldOff, Trash2 } from "@hvelv/ui/components/icons";

import {
  canRemind,
  canResend,
  canRevoke,
  reminderUnavailableReason,
  resendUnavailableReason,
} from "@/features/sharing/shared/invitations/shared.ts";

interface RecipientActionsProps {
  recipientId: string;
  status: InvitationRecipientStatus;
  campaignStatus: InviteCampaignStatus;
  sentAt: string | null;
  lastResentAt: string | null;
  firstViewedAt: string | null;
  busyRecipientId?: string | null | undefined;
  onRemind?: ((recipientId: string) => void) | undefined;
  onResend: (recipientId: string) => void;
  onRevoke: (recipientId: string) => void;
  onDelete?: ((recipientId: string) => void) | undefined;
}

export function RecipientActions({
  recipientId,
  status,
  campaignStatus,
  sentAt,
  lastResentAt,
  firstViewedAt,
  busyRecipientId,
  onRemind,
  onResend,
  onRevoke,
  onDelete,
}: RecipientActionsProps) {
  const { t } = useLingui();
  const isBusy = busyRecipientId === recipientId;
  const showRemind = canRemind(status, firstViewedAt) && onRemind;
  const remindBlockedReason = reminderUnavailableReason(
    status,
    firstViewedAt,
    sentAt,
    lastResentAt,
  );
  const reminderReady = showRemind && remindBlockedReason === null;
  const showResend = canResend(status, firstViewedAt, campaignStatus);
  const resendBlockedReason = resendUnavailableReason(
    status,
    firstViewedAt,
    sentAt,
    lastResentAt,
    campaignStatus,
  );
  const resendReady = showResend && resendBlockedReason === null;
  const showRevoke = canRevoke(status);
  const remindDisabledTip =
    remindBlockedReason === "missing_delivery"
      ? t`Reminder is unavailable until this invitation delivery is recorded`
      : t`Reminders are available 30 minutes after the last email was sent`;

  if (!showRemind && !showResend && !showRevoke && !onDelete) {
    return null;
  }

  return (
    <div className="flex justify-end">
      <div className="flex items-center gap-1">
        {showRemind ? (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={!reminderReady || isBusy}
            tooltip={reminderReady ? t`Send reminder` : undefined}
            disabledTooltip={remindDisabledTip}
            onClick={() => onRemind(recipientId)}
            icon={<Bell className="h-4 w-4" />}
          />
        ) : null}
        {showResend ? (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={!resendReady || isBusy}
            tooltip={resendReady ? t`Resend invitation` : undefined}
            disabledTooltip={t`Resend is available 30 minutes after the last email was sent`}
            onClick={() => onResend(recipientId)}
            icon={<RotateCcw className="h-4 w-4" />}
          />
        ) : null}
        {showRevoke ? (
          <Button
            variant="ghost-destructive"
            size="icon"
            className="h-8 w-8"
            disabled={isBusy}
            tooltip={t`Revoke access`}
            onClick={() => onRevoke(recipientId)}
            icon={<ShieldOff className="h-4 w-4" />}
          />
        ) : null}
        {onDelete ? (
          <Button
            variant="ghost-destructive"
            size="icon"
            className="h-8 w-8"
            disabled={isBusy}
            tooltip={t`Delete record`}
            onClick={() => onDelete(recipientId)}
            icon={<Trash2 className="h-4 w-4" />}
          />
        ) : null}
      </div>
    </div>
  );
}
