"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";

import { requestErrorMessage } from "@/lib/api/clientErrors";

export function DataTableErrorBanner({
  error,
  hasRows,
  fallback,
  onRetry,
}: {
  error: unknown;
  hasRows: boolean;
  fallback: string;
  onRetry?: (() => void) | undefined;
}) {
  const { t } = useLingui();

  return (
    <div
      role="alert"
      className="border-destructive/50 bg-destructive/5 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2"
    >
      <span className="text-sm">
        {hasRows
          ? t`The last request failed. Showing the previously loaded data.`
          : requestErrorMessage(error, fallback)}
      </span>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry} text={t`Retry`} />
      ) : null}
    </div>
  );
}
