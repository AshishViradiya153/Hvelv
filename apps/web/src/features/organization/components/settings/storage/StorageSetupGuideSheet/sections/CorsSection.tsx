/* @license Enterprise */

"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";

import type { StorageProviderGuide } from "../../storageProviderUi";

interface CorsSectionProps {
  guide: StorageProviderGuide;
  corsConfigJson: string;
  currentOrigin: string;
  disabled?: boolean | undefined;
  isCopying: boolean;
  onCopy: () => void;
}

export function CorsSection({
  guide,
  corsConfigJson,
  currentOrigin,
  disabled,
  isCopying,
  onCopy,
}: CorsSectionProps) {
  const { t } = useLingui();
  const { corsWhere } = guide;

  return (
    <div className="space-y-2">
      <div className="font-medium">{t`Step 5 - CORS (if needed)`}</div>
      <div className="text-muted-foreground text-xs leading-relaxed">
        <Trans>
          If your browser needs direct uploads/downloads, add a bucket CORS rule
          allowing your app origin. Replace the origin below if needed.
        </Trans>
      </div>
      <div className="text-muted-foreground text-xs">
        <Trans>
          Where to configure:{" "}
          <span className="text-foreground font-medium">{corsWhere}</span>
        </Trans>
      </div>
      <div className="text-muted-foreground text-xs">
        <Trans>
          Allowed origin:{" "}
          <span className="text-foreground font-medium">{currentOrigin}</span>
        </Trans>
      </div>
      <div className="bg-muted/30 rounded-md border p-3">
        <pre className="max-h-[320px] overflow-auto font-mono text-xs leading-relaxed wrap-break-word whitespace-pre-wrap">
          {corsConfigJson}
        </pre>
      </div>
      <div className="flex justify-end">
        <Button
          type="button"
          variant="secondary"
          loading={isCopying}
          disabled={disabled}
          onClick={onCopy}
          text={t`Copy CORS`}
        />
      </div>
    </div>
  );
}
