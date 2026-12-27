/* @license Enterprise */

"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";

import type { StorageProviderGuide } from "../../storageProviderUi";

interface PermissionsPolicyProps {
  guide: StorageProviderGuide;
  provider: string;
  policyJson: string;
  permissionsPrefix: string;
  requiresEndpoint: boolean;
  disabled?: boolean | undefined;
  isCopying: boolean;
  onCopy: () => void;
}

export function PermissionsPolicy({
  guide,
  policyJson,
  permissionsPrefix,
  disabled,
  isCopying,
  onCopy,
}: PermissionsPolicyProps) {
  const { t } = useLingui();
  const { permissionsWhere, policyDocLabel, policyShapeNote } = guide;

  return (
    <div className="space-y-2">
      <div className="font-medium">
        {t`Step 4`} - {policyDocLabel} ({t`minimal`})
      </div>
      <div className="text-muted-foreground text-xs leading-relaxed">
        <Trans>
          Attach this policy to the user/role (or equivalent) used by your
          access keys. It scopes access to your bucket and the configured prefix
          only.
        </Trans>
        <div className="mt-2">
          <Trans>
            Bulk downloads create a ZIP under{" "}
            <span className="text-foreground font-mono">
              {permissionsPrefix}exports/bulk-download/
            </span>
            . If you’d like, add a bucket lifecycle rule to automatically delete
            that export folder after a few days.
          </Trans>
        </div>
        <div className="mt-2">
          <Trans>
            Where to apply:{" "}
            <span className="text-foreground font-medium">
              {permissionsWhere}
            </span>
          </Trans>
        </div>
        {policyShapeNote ? (
          <div className="mt-2 space-y-1">
            <p>{policyShapeNote}</p>
            <ul className="list-disc space-y-1 pl-4">
              <li>
                <Trans>
                  <span className="text-foreground font-medium">
                    List bucket
                  </span>{" "}
                  restricted to the prefix
                </Trans>
              </li>
              <li>
                <Trans>
                  <span className="text-foreground font-medium">
                    Get/Put/Delete objects
                  </span>{" "}
                  restricted to the same prefix
                </Trans>
              </li>
              <li>
                <Trans>
                  <span className="text-foreground font-medium">
                    Abort multipart upload
                  </span>{" "}
                  on the same prefix
                </Trans>
              </li>
            </ul>
          </div>
        ) : null}
      </div>
      <div className="bg-muted/30 rounded-md border p-3">
        <pre className="max-h-[320px] overflow-auto font-mono text-xs leading-relaxed wrap-break-word whitespace-pre-wrap">
          {policyJson}
        </pre>
      </div>
      <div className="flex justify-end">
        <Button
          type="button"
          variant="secondary"
          loading={isCopying}
          disabled={disabled}
          onClick={onCopy}
          text={t`Copy policy`}
        />
      </div>
    </div>
  );
}
