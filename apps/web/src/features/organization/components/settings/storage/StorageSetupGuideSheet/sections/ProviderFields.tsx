/* @license Enterprise */

"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import {
  needsEndpoint,
  type StorageProvider,
} from "@hvelv/object-storage/shared";

import type { StorageProviderGuide } from "../../storageProviderUi";

interface ProviderFieldsProps {
  provider: StorageProvider;
  guide: StorageProviderGuide;
  bucket: string;
  keyPrefix: string;
}

export function ProviderFields({
  provider,
  guide,
  bucket,
  keyPrefix,
}: ProviderFieldsProps) {
  const { t } = useLingui();
  const {
    label: providerName,
    keysWhere,
    endpointEx,
    endpointFmt: endpointHint,
    regionHint: providerRegionHint,
    showPathStyle,
  } = guide;
  const requiresEndpoint = needsEndpoint(provider);
  const trimmedBucket = bucket.trim();
  const keyPrefixValue = keyPrefix || "hvelv/";

  return (
    <div className="space-y-2">
      <div className="font-medium">{t`Step 3 - Configure provider fields`}</div>
      <div className="text-muted-foreground text-xs leading-relaxed">
        <Trans>
          In Hvelv, select{" "}
          <span className="text-foreground font-medium">{providerName}</span>{" "}
          and fill:
        </Trans>
      </div>
      <ul className="text-muted-foreground list-disc space-y-1 pl-4 text-xs leading-relaxed">
        <li>
          <Trans>
            <span className="text-foreground font-medium">Bucket</span>: the
            bucket name (example: <span className="font-mono">my-bucket</span>)
          </Trans>
        </li>
        <li>
          <Trans>
            <span className="text-foreground font-medium">Prefix</span>:{" "}
            <span className="font-mono">hvelv/</span> (trailing slash required)
          </Trans>
        </li>
        <li>
          <Trans>
            <span className="text-foreground font-medium">Access key</span>:
            from{" "}
            <span className="text-foreground font-medium">{keysWhere}</span>
          </Trans>
        </li>
        <li>
          <Trans>
            <span className="text-foreground font-medium">Secret key</span>:
            shown once when you create the key (store it securely)
          </Trans>
        </li>
        {!requiresEndpoint ? (
          <>
            <li>
              <Trans>
                <span className="text-foreground font-medium">
                  Signing region
                </span>
                : your AWS region (example:{" "}
                <span className="font-mono">us-east-1</span>)
              </Trans>
            </li>
            <li>
              <Trans>
                <span className="text-foreground font-medium">Endpoint</span>:
                not required (Hvelv uses the standard AWS endpoint)
              </Trans>
            </li>
          </>
        ) : (
          <>
            <li className="text-muted-foreground text-xs leading-relaxed">
              <Trans>
                <span className="text-foreground font-medium">Endpoint</span>:{" "}
                <span className="text-foreground font-medium">
                  {endpointHint}
                </span>
              </Trans>
              {endpointEx ? (
                <span>
                  {" "}
                  (<Trans>example:</Trans>{" "}
                  <span className="font-mono">{endpointEx}</span>)
                </span>
              ) : null}
            </li>
            <li>
              <Trans>
                <span className="text-foreground font-medium">
                  Signing region
                </span>
                :{" "}
                <span className="text-foreground font-medium">
                  {providerRegionHint}
                </span>
              </Trans>
            </li>
            {showPathStyle ? (
              <li>
                <Trans>
                  <span className="text-foreground font-medium">
                    Path-style addressing
                  </span>
                  : enable for most MinIO installs
                </Trans>
              </li>
            ) : null}
          </>
        )}
      </ul>
      <div className="text-muted-foreground text-xs leading-relaxed">
        <Trans>
          Tip: Endpoint/region quick reference -{" "}
          <span className="text-foreground font-medium">{endpointHint}</span>
          {" · "}
          <span className="text-foreground font-medium">
            {providerRegionHint}
          </span>
        </Trans>
      </div>

      <div className="bg-muted/30 rounded-md border p-3">
        <div className="text-foreground text-xs font-medium">
          {t`Copy/paste checklist`}
        </div>
        <ul className="text-muted-foreground mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed">
          <li>
            {trimmedBucket ? (
              <Trans>
                <span className="text-foreground font-medium">Bucket</span>:{" "}
                &quot;{trimmedBucket}&quot;
              </Trans>
            ) : (
              <Trans>
                <span className="text-foreground font-medium">Bucket</span>:
                matches your provider bucket name
              </Trans>
            )}
          </li>
          <li>
            <Trans>
              <span className="text-foreground font-medium">Prefix</span>:{" "}
              <span className="font-mono">{keyPrefixValue}</span> (must end with{" "}
              <span className="font-mono">/</span>)
            </Trans>
          </li>
          <li>
            <Trans>
              <span className="text-foreground font-medium">Access key</span> +{" "}
              <span className="text-foreground font-medium">Secret key</span>:
              created in{" "}
              <span className="text-foreground font-medium">{keysWhere}</span>
            </Trans>
          </li>
          {!requiresEndpoint ? (
            <>
              <li>
                <Trans>
                  <span className="text-foreground font-medium">Region</span>:
                  your bucket region (example{" "}
                  <span className="font-mono">us-east-1</span>)
                </Trans>
              </li>
              <li>
                <Trans>
                  <span className="text-foreground font-medium">Endpoint</span>:
                  leave empty
                </Trans>
              </li>
            </>
          ) : (
            <>
              <li className="text-muted-foreground text-xs leading-relaxed">
                <Trans>
                  <span className="text-foreground font-medium">Endpoint</span>:{" "}
                  <span className="text-foreground font-medium">
                    {endpointHint}
                  </span>
                </Trans>
                {endpointEx ? (
                  <span>
                    {" "}
                    (<Trans>example:</Trans>{" "}
                    <span className="font-mono">{endpointEx}</span>)
                  </span>
                ) : null}
              </li>
              <li>
                <Trans>
                  <span className="text-foreground font-medium">Region</span>:{" "}
                  <span className="text-foreground font-medium">
                    {providerRegionHint}
                  </span>
                </Trans>
              </li>
            </>
          )}
          {showPathStyle ? (
            <li>
              <Trans>
                <span className="text-foreground font-medium">
                  Path-style addressing
                </span>
                : enabled (recommended for most MinIO installs)
              </Trans>
            </li>
          ) : null}
        </ul>
      </div>
    </div>
  );
}
