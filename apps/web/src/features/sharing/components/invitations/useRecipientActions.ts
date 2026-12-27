"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { ActionOutcome } from "@/features/auth/server";
import {
  remindLinkInvitation,
  resendLinkInvitation,
  revokeLinkInvitation,
} from "@/lib/actions/linkInvite";

export function useRecipientActions({
  organizationId,
  onSuccess,
}: {
  organizationId: string;
  onSuccess: () => void;
}) {
  const { t } = useLingui();
  const [busyRecipientId, setBusyRecipientId] = React.useState<string | null>(
    null,
  );

  const run = React.useCallback(
    async <T>(
      recipientId: string,
      action: () => Promise<ActionOutcome<T>>,
      fallbackError: string,
    ): Promise<ActionOutcome<T>> => {
      setBusyRecipientId(recipientId);
      try {
        const result = await action();
        if (result.success) {
          onSuccess();
        } else {
          toast.error(result.error);
        }
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : fallbackError;
        toast.error(message);
        return { success: false, error: message };
      } finally {
        setBusyRecipientId(null);
      }
    },
    [onSuccess],
  );

  const resend = React.useCallback(
    (recipientId: string) =>
      run(
        recipientId,
        () =>
          resendLinkInvitation({
            recipientId,
            organizationId,
          }),
        t`Resend failed`,
      ),
    [organizationId, run, t],
  );

  const revoke = React.useCallback(
    (recipientId: string) =>
      run(
        recipientId,
        () =>
          revokeLinkInvitation({
            recipientId,
            organizationId,
          }),
        t`Revoke failed`,
      ),
    [organizationId, run, t],
  );

  const remind = React.useCallback(
    (recipientId: string) =>
      run(
        recipientId,
        () =>
          remindLinkInvitation({
            recipientId,
            organizationId,
          }),
        t`Reminder failed`,
      ),
    [organizationId, run, t],
  );

  return { resend, revoke, remind, busyRecipientId };
}
