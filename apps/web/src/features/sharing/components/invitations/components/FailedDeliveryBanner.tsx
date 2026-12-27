"use client";

import { Plural, useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";

import { linkInvitationUiMessages } from "@/features/sharing/shared/invitations/templates/template.ts";

/** Failed-delivery alert row with the single-campaign retry shortcut. */
export function FailedDeliveryBanner({
  failedDeliveryCount,
  retryPendingRecipientCount,
  onRetry,
}: {
  failedDeliveryCount: number;
  /** Set only when exactly one retryable campaign exists and actions are allowed. */
  retryPendingRecipientCount?: number | null | undefined;
  onRetry?: (() => void) | undefined;
}) {
  const { i18n } = useLingui();
  const translateMessage = msgTr(i18n);

  if (failedDeliveryCount === 0) return null;

  return (
    <div
      role="alert"
      className="bg-destructive/10 border-destructive/20 text-destructive flex flex-col gap-2 rounded-md border px-3 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <span>
        <Plural
          value={failedDeliveryCount}
          one="# invitation failed to send. Retry from the campaign below or resend individually."
          other="# invitations failed to send. Retry from the campaigns below or resend individually."
        />
      </span>
      {retryPendingRecipientCount != null && onRetry ? (
        <Button
          variant="ghost-destructive-subtle"
          size="sm"
          className="h-7 shrink-0 text-xs underline"
          text={translateMessage(linkInvitationUiMessages.retryFailuresButton, {
            count: retryPendingRecipientCount,
          })}
          onClick={onRetry}
        />
      ) : null}
    </div>
  );
}
