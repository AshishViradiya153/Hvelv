/* @license Enterprise */

"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import type { StorageProviderGuide } from "../../storageProviderUi";

interface SetupIntroProps {
  guide: StorageProviderGuide;
  permissionsPrefix: string;
}

export function SetupIntro({ guide, permissionsPrefix }: SetupIntroProps) {
  const { t } = useLingui();
  const { bucketWhere, keysWhere, setupTips } = guide;

  return (
    <>
      <div className="space-y-2">
        <div className="font-medium">{t`Before you start`}</div>
        <ul className="text-muted-foreground list-disc space-y-1 pl-4 text-xs leading-relaxed">
          <li>
            <Trans>
              Use a dedicated prefix. Hvelv only reads/writes under{" "}
              <span className="text-foreground font-medium">
                {permissionsPrefix}
              </span>
              .
            </Trans>
          </li>
          <li>
            <Trans>
              New uploads stay under this prefix. Importing files you already
              have is a separate opt-in in Storage settings.
            </Trans>
          </li>
          <li>
            <Trans>
              Keep the bucket private. Only grant the minimal permissions shown
              below.
            </Trans>
          </li>
          <li>
            <Trans>
              Credentials are encrypted in your browser before they are sent,
              stored encrypted at rest, and never shown again after you save
              them.
            </Trans>
          </li>
        </ul>
      </div>

      {setupTips.length > 0 ? (
        <div className="space-y-2">
          <div className="font-medium">{t`Provider-specific tips`}</div>
          <ul className="text-muted-foreground list-disc space-y-1 pl-4 text-xs leading-relaxed">
            {setupTips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="font-medium">{t`Step 1 - Create a bucket`}</div>
        <div className="text-muted-foreground text-xs leading-relaxed">
          <Trans>
            Create a bucket (or choose an existing one dedicated for Hvelv).
            Fill the bucket name in the Storage settings.
          </Trans>
        </div>
        <div className="text-muted-foreground text-xs">
          <Trans>
            Where to do this:{" "}
            <span className="text-foreground font-medium">{bucketWhere}</span>
          </Trans>
        </div>
      </div>

      <div className="space-y-2">
        <div className="font-medium">{t`Step 2 - Create access keys`}</div>
        <div className="text-muted-foreground text-xs leading-relaxed">
          <Trans>
            Create an access key that has access to this bucket and prefix only.
            You will paste the Access key and Secret key into Hvelv once.
          </Trans>
        </div>
        <div className="text-muted-foreground text-xs">
          <Trans>
            Where to do this:{" "}
            <span className="text-foreground font-medium">{keysWhere}</span>
          </Trans>
        </div>
      </div>
    </>
  );
}
