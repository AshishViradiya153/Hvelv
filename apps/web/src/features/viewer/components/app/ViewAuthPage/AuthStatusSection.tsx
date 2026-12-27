"use client";

import { Trans } from "@lingui/react/macro";

import { Spinner } from "@hvelv/ui/components/spinner";

export function AuthStatusSection({
  hasValidSession,
  error,
}: {
  hasValidSession: boolean;
  error: string | null;
}) {
  return (
    <>
      {hasValidSession && (
        <p className="mx-auto text-center text-sm">
          <Spinner className="mx-auto size-8" />
        </p>
      )}
      {error && (
        <div
          className="bg-destructive/10 text-destructive rounded-md p-3 text-sm"
          role="alert"
        >
          {error}
        </div>
      )}
    </>
  );
}

export function AuthenticatedNotice() {
  return (
    <div className="space-y-4">
      <div className="text-center text-sm text-inherit opacity-80">
        <p>
          <Trans>You are already authenticated.</Trans>
        </p>
        <p className="mt-2">
          <Trans>Please wait while we load your content...</Trans>
        </p>
      </div>
    </div>
  );
}
