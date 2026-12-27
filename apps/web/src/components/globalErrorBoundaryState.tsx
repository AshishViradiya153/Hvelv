"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { AlertTriangle, RefreshCw } from "@hvelv/ui/components/icons";

import { authClient } from "@/features/auth/shared/core/authClient";

import {
  ERROR_BOUNDARY_LABELS_EN,
  type GlobalErrorLabels,
} from "./globalErrorBoundaryLabels";

export type FallbackProps = {
  error: unknown;
  resetErrorBoundary: (...args: unknown[]) => void;
};

function useGlobalErrorLabels(): GlobalErrorLabels {
  const { t } = useLingui();
  return useMemo(
    () => ({
      unknownError: t`An unknown error occurred`,
      title: t`Sorry! An unexpected error occurred.`,
      applicationError: t`Application error: a client-side exception has occurred (see browser console for more information)`,
      translateExtensionTitle: t`This error might be caused by Google translate or third-party browser extensions`,
      translateExtensionBody: (code: string) =>
        t`Try to avoid using Google translate or disable certain browser extensions to avoid running into the ${code} error.`,
      refreshBrowser: t`Refresh the browser`,
      recommendationsTitle: t`We recommend trying the following:`,
      refreshPage: t`Refresh the page`,
      signOutAndBackIn: t`Sign out and sign back in`,
      clearBrowserStorage: t`Clear your browser storage`,
      disableExtensions: t`Disable browser extensions that might modify page content`,
      contactSupport: t`If the problem persists, please contact support for assistance`,
      returnToDashboard: t`Return to dashboard`,
      reloadDashboard: t`Reload dashboard`,
      errorDetailsDev: t`Error Details (Development)`,
    }),
    [t],
  );
}

type ErrorBoundaryProps = FallbackProps & {
  labels: GlobalErrorLabels;
};

function handleClearStorage() {
  try {
    localStorage.clear();
    sessionStorage.clear();
  } catch {
    // storage may be blocked (private mode)
  }
  window.location.reload();
}

function handleRefresh() {
  window.location.reload();
}

function GlobalErrorBoundaryView({
  error,
  resetErrorBoundary,
  labels,
}: ErrorBoundaryProps) {
  const router = useRouter();
  const checkIsError = error instanceof Error;

  const errorMessage = checkIsError ? error.message : labels.unknownError;
  const isRemoveChildError = checkIsError
    ? errorMessage.includes("Failed to execute 'removeChild' on 'Node'")
    : false;
  const isInsertBeforeError = checkIsError
    ? errorMessage.includes("Failed to execute 'insertBefore' on 'Node'")
    : false;

  const domMutationCode = errorMessage.match(/'[^']+' on 'Node'/)?.[0] ?? "";

  const handleSignOut = async () => {
    // /log-in bounces signed-in users back to the dashboard, so the
    // session must actually end first or recovery loops forever.
    await authClient.signOut().catch(() => undefined);
    router.push("/log-in");
    router.refresh();
  };

  return (
    <div className="bg-background flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        <header className="mb-8 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-lg font-bold"
          >
            Hvelv
          </Link>
        </header>

        <Card className="w-full">
          <CardHeader className="text-center">
            <div className="bg-destructive/10 mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full">
              <AlertTriangle className="text-destructive h-6 w-6" />
            </div>
            <CardTitle className="text-destructive text-xl">
              {labels.title}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2 text-center">
              <p className="text-muted-foreground">{labels.applicationError}</p>
              {process.env.NODE_ENV === "development" && (
                <p className="bg-muted rounded p-2 text-left font-mono text-sm">
                  {errorMessage}
                </p>
              )}
            </div>

            {isRemoveChildError || isInsertBeforeError ? (
              <div className="bg-warning/10 border-warning/20 rounded-lg border p-4">
                <h3 className="text-warning mb-2 font-semibold">
                  {labels.translateExtensionTitle}
                </h3>
                <p className="text-muted-foreground mb-3 text-sm">
                  {labels.translateExtensionBody(domMutationCode)}
                </p>
                <Button
                  variant="outline"
                  onClick={handleRefresh}
                  className="w-full"
                  icon={<RefreshCw className="h-4 w-4" />}
                  text={labels.refreshBrowser}
                />
              </div>
            ) : (
              <div className="bg-muted/50 rounded-lg p-4">
                <h3 className="mb-3 font-semibold">
                  {labels.recommendationsTitle}
                </h3>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-center gap-2">
                    <span className="bg-primary h-2 w-2 rounded-full" />
                    <Button
                      variant="link"
                      onClick={handleRefresh}
                      className="h-auto p-0 text-sm"
                      text={labels.refreshPage}
                    />
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="bg-primary h-2 w-2 rounded-full" />
                    <Button
                      variant="link"
                      onClick={handleSignOut}
                      className="h-auto p-0 text-sm"
                      text={labels.signOutAndBackIn}
                    />
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="bg-primary h-2 w-2 rounded-full" />
                    <Button
                      variant="link"
                      onClick={handleClearStorage}
                      className="h-auto p-0 text-sm"
                      text={labels.clearBrowserStorage}
                    />
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="bg-primary h-2 w-2 rounded-full" />
                    <span>{labels.disableExtensions}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="bg-primary h-2 w-2 rounded-full" />
                    <span>{labels.contactSupport}</span>
                  </li>
                </ul>
              </div>
            )}

            <div className="flex justify-center gap-3">
              {process.env.NODE_ENV !== "production" ? (
                <Button
                  variant="outline"
                  onClick={resetErrorBoundary}
                  className="max-w-xs flex-1"
                  text={labels.returnToDashboard}
                />
              ) : (
                <Button
                  variant="outline"
                  onClick={handleRefresh}
                  className="max-w-xs flex-1"
                  icon={<RefreshCw className="h-4 w-4" />}
                  text={labels.reloadDashboard}
                />
              )}
            </div>

            {process.env.NODE_ENV === "development" && (
              <details className="text-sm">
                <summary className="mb-2 cursor-pointer font-medium">
                  {labels.errorDetailsDev}
                </summary>
                <pre className="bg-muted overflow-auto rounded p-3 text-xs">
                  {checkIsError ? error.stack : JSON.stringify(error, null, 2)}
                </pre>
              </details>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function GlobalErrorBoundary(props: FallbackProps) {
  const labels = useGlobalErrorLabels();
  return <GlobalErrorBoundaryView {...props} labels={labels} />;
}

export function GlobalErrorBootstrap(props: FallbackProps) {
  return (
    <GlobalErrorBoundaryView {...props} labels={ERROR_BOUNDARY_LABELS_EN} />
  );
}
