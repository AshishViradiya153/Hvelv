/* @license Enterprise */

"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";

interface CredentialsStatusProps {
  accessKeyIdLast4?: string | undefined;
  isPending: boolean;
  onTest: () => void;
  onRotate: () => void;
}

export function CredentialsStatus({
  accessKeyIdLast4,
  isPending,
  onTest,
  onRotate,
}: CredentialsStatusProps) {
  const { t } = useLingui();

  return (
    <div className="bg-muted/30 rounded-md border p-3 text-sm">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="font-medium">{t`Credentials`}</div>
          <div className="text-muted-foreground mt-1 text-xs leading-relaxed">
            {accessKeyIdLast4 ? (
              <Trans>Access key ends with {accessKeyIdLast4}. </Trans>
            ) : null}
            <Trans>
              For security, we never show stored secrets again. Rotate to
              replace.
            </Trans>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            loading={isPending}
            disabled={isPending}
            onClick={onTest}
            text={t`Test connection`}
          />
          <Button
            type="button"
            variant="secondary"
            loading={isPending}
            disabled={isPending}
            onClick={onRotate}
            text={t`Rotate credentials`}
          />
        </div>
      </div>
    </div>
  );
}
