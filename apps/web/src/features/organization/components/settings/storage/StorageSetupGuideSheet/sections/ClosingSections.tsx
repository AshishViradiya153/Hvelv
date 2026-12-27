/* @license Enterprise */

"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { HVELV_BOOKING_URL } from "@hvelv/shared/lib/brand";

import type { StorageProviderGuide } from "../../storageProviderUi";

interface ClosingSectionsProps {
  guide: StorageProviderGuide;
}

export function ClosingSections({ guide }: ClosingSectionsProps) {
  const { t } = useLingui();
  const { helpLinks } = guide;

  return (
    <>
      <div className="space-y-2">
        <div className="font-medium">{t`Step 6 - Test and connect`}</div>
        <div className="text-muted-foreground text-xs leading-relaxed">
          <Trans>
            Use{" "}
            <span className="text-foreground font-medium">Test connection</span>{" "}
            to validate bucket access and prefix-scoped list permissions, then{" "}
            <span className="text-foreground font-medium">Connect</span>.
          </Trans>
        </div>
      </div>

      <div className="space-y-2">
        <div className="font-medium">
          {t`Step 7 - Encryption, cleanup, and changing destinations`}
        </div>
        <ul className="text-muted-foreground list-disc space-y-1 pl-4 text-xs leading-relaxed">
          <li>
            {t`Objects are encrypted with your bucket's default encryption settings. Hvelv does not force a KMS key, so no KMS permissions are needed.`}
          </li>
          <li>
            {t`Enable bucket versioning on your bucket. Hvelv deletes are permanent; versioning is your recovery path for accidental deletions.`}
          </li>
          <li>
            {t`Add a bucket lifecycle rule that aborts incomplete multipart uploads after a few days — abandoned uploads keep billed storage until aborted.`}
          </li>
          <li>
            {t`Disconnecting or changing destination never moves or deletes files in your bucket. Existing documents keep pointing at the previous bucket under the same keys until you copy them over.`}
          </li>
        </ul>
      </div>

      <div className="space-y-2">
        <div className="font-medium">{t`Helpful links (official docs)`}</div>
        <ul className="text-muted-foreground list-disc space-y-1 pl-4 text-xs leading-relaxed">
          {helpLinks.map((helpLink) => (
            <li key={helpLink.href}>
              <a
                href={helpLink.href}
                target="_blank"
                rel="noreferrer"
                className="text-foreground underline underline-offset-4 hover:opacity-90"
              >
                {helpLink.label}
              </a>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2">
        <div className="font-medium">{t`Need help?`}</div>
        <div className="text-muted-foreground text-xs leading-relaxed">
          <Trans>
            If you get stuck during setup,{" "}
            <a
              href={HVELV_BOOKING_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-foreground underline underline-offset-4 hover:opacity-90"
            >
              contact us
            </a>
            .
          </Trans>
        </div>
      </div>
    </>
  );
}
