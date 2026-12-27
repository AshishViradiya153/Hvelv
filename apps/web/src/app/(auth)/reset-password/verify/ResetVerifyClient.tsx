"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";

import {
  AuthVerifyPanel,
  buildLogInUrl,
  readResetFlowStage,
  RESET_PASSWORD_PATH,
  setResetFlowStage,
  useResetFlowGuard,
  useResetSession,
} from "@/features/auth";

export function ResetVerifyClient() {
  const { t } = useLingui();
  const router = useRouter();
  const resetMeta = useResetSession(useSearchParams().toString(), "verify");
  const isLoading = resetMeta === null;

  const afterPasswordReset = resetMeta?.afterPasswordReset;
  const flowStage = readResetFlowStage();
  const hasResetToken =
    resetMeta?.hasToken === true &&
    flowStage !== "reset" &&
    flowStage !== "done";

  const logInHref = useMemo(
    () =>
      buildLogInUrl({
        returnTo: afterPasswordReset ?? undefined,
      }),
    [afterPasswordReset],
  );

  const resetPasswordHref = RESET_PASSWORD_PATH;

  useResetFlowGuard({
    page: "verify",
    logInHref,
    resetPasswordHref,
  });

  const handleContinue = useCallback(() => {
    setResetFlowStage("reset");
    router.replace(resetPasswordHref);
  }, [resetPasswordHref, router]);

  return (
    <AuthVerifyPanel
      title={<Trans>Confirm password update</Trans>}
      hasToken={hasResetToken}
      isLoading={isLoading}
      onConfirm={handleContinue}
      confirmText={t`Continue`}
      invalidMessage={
        <Trans>
          This link is invalid or has expired. Request a new reset link from log
          in.
        </Trans>
      }
      description={
        <Trans>
          You&apos;re almost done. Continue to choose a new password for your
          account.
        </Trans>
      }
      invalidFooter={
        <div className="flex justify-center">
          <Button variant="link" className="cursor-pointer p-0 text-sm" asChild>
            <Link href={logInHref}>
              <Trans>Back to log in</Trans>
            </Link>
          </Button>
        </div>
      }
    />
  );
}
