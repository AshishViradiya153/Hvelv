"use client";

import { useState, useTransition } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import {
  CheckEmailInboxNotice,
  PasswordResetMailButton,
  useCurrentUser,
  useLinkedAccounts,
  useResetCooldown,
} from "@/features/auth";
import { requestPasswordReset } from "@/lib/actions/passwordReset";
import { EMAIL } from "@/lib/i18n/globalTerms";

export function PasswordSettings() {
  const { t } = useLingui();
  const { data: user, isLoading: isLoadingUser } = useCurrentUser();
  const [sentThisVisit, setSentThisVisit] = useState(false);
  const [isSending, startSend] = useTransition();
  const { canSend, cooldownLabel, recordSent } = useResetCooldown(user?.email);
  const showSentNotice = sentThisVisit || Boolean(user?.email && !canSend);

  const {
    hasCredential,
    error: loadError,
    isLoading: isLoadingAccounts,
  } = useLinkedAccounts(user?.id);

  const handleSendResetEmail = () => {
    if (!user?.email) return;
    if (!canSend) {
      toast.message(
        t`Please wait ${cooldownLabel} before requesting another email.`,
      );
      return;
    }

    startSend(async () => {
      const result = await requestPasswordReset();

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      recordSent();
      setSentThisVisit(true);
    });
  };

  if (!user && !isLoadingUser) {
    return (
      <Card className="gap-0 p-0!">
        <CardHeader className="flex flex-col gap-0 border-b py-2!">
          <CardTitle className="text-base font-medium">
            <Trans>Password</Trans>
          </CardTitle>
        </CardHeader>
        <CardContent className="px-6 py-4">
          <p className="text-muted-foreground text-sm">
            <Trans>You must be logged in.</Trans>
          </p>
        </CardContent>
      </Card>
    );
  }

  const description = isLoadingAccounts
    ? t`Manage the password for your account.`
    : hasCredential
      ? t`To change your password, we email you a verification link. You confirm the update, then set a new password on a secure page. Other sessions are signed out after a successful reset.`
      : t`To add a password for ${EMAIL} and password log in, we email you a verification link. You confirm, then choose your password on a secure page.`;

  const userEmail = user?.email ?? "";

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">
          <Trans>Password</Trans>
        </CardTitle>
        <CardDescription className="text-xs">{description}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-y-6 border-b px-6 py-4 last:border-none">
        <div className="flex flex-col gap-2 md:grid md:grid-cols-12">
          <div className="col-span-4 flex flex-col gap-2">
            <span className="text-sm font-medium">
              <Trans>Status</Trans>
            </span>
            {isLoadingUser || isLoadingAccounts ? (
              <span aria-busy="true">
                <Skeleton className="h-3 w-48" />
              </span>
            ) : (
              <p className="text-muted-foreground text-xs">
                {hasCredential ? (
                  <Trans>A password is set for this account.</Trans>
                ) : (
                  <Trans>
                    No password yet - email code or social sign-in only.
                  </Trans>
                )}
              </p>
            )}
          </div>
          <div className="col-span-8 flex flex-col gap-1">
            {loadError ? (
              <p className="text-destructive text-sm">
                {loadError instanceof Error
                  ? loadError.message
                  : t`Could not load account settings.`}
              </p>
            ) : isLoadingUser || isLoadingAccounts ? (
              <span aria-busy="true">
                <Skeleton className="h-4 w-3/4" />
              </span>
            ) : (
              <p className="text-foreground text-sm">{userEmail}</p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2 md:grid md:grid-cols-12">
          <div className="col-span-4 flex flex-col gap-2">
            <span className="text-sm font-medium">
              <Trans>Verification email</Trans>
            </span>
            <p className="text-muted-foreground text-xs">
              <Trans>
                We send a link to {userEmail}. Open it to verify, then set your
                new password.
              </Trans>
            </p>
          </div>
          <div className="col-span-8 flex w-full flex-col items-stretch gap-3">
            {isLoadingUser || isLoadingAccounts ? (
              <PasswordResetMailButton
                canSend={false}
                cooldownLabel={cooldownLabel}
                hasCredential={hasCredential}
                isResend={false}
                disabled
                loading={false}
                onClick={() => {}}
              />
            ) : showSentNotice ? (
              <CheckEmailInboxNotice
                email={userEmail}
                variant="password-reset"
                className="w-full"
                footer={
                  <PasswordResetMailButton
                    canSend={canSend}
                    cooldownLabel={cooldownLabel}
                    hasCredential={hasCredential}
                    isResend
                    disabled={
                      !canSend || isSending || isLoadingAccounts || !!loadError
                    }
                    loading={isSending}
                    onClick={handleSendResetEmail}
                  />
                }
              />
            ) : (
              <PasswordResetMailButton
                canSend={canSend}
                cooldownLabel={cooldownLabel}
                hasCredential={hasCredential}
                isResend={false}
                disabled={
                  !canSend || isSending || isLoadingAccounts || !!loadError
                }
                loading={isSending}
                onClick={handleSendResetEmail}
              />
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
