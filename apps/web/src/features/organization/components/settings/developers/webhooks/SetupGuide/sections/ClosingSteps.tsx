"use client";

import { useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Step } from "./Step";

export function ClosingSteps() {
  const { t } = useLingui();

  const links = useMemo(
    () => [
      {
        label: t`Webhook.site (quick test endpoint)`,
        href: "https://webhook.site/",
      },
      { label: t`ngrok (local dev tunnel)`, href: "https://ngrok.com/docs" },
    ],
    [t],
  );

  return (
    <>
      <Step title={t`Troubleshooting`}>
        <ul className="text-muted-foreground list-disc space-y-1 pl-4 text-xs leading-relaxed">
          <li>
            <Trans>
              <span className="text-foreground font-medium">Timeouts</span>:
              respond within 15s (queue work).
            </Trans>
          </li>
          <li>
            <Trans>
              <span className="text-foreground font-medium">Duplicates</span>:
              delivery is at-least-once — dedupe on the{" "}
              <span className="font-mono">Idempotency-Key</span> header and
              order on <span className="font-mono">eventDate</span> +{" "}
              <span className="font-mono">eventId</span>.
            </Trans>
          </li>
          <li>
            <Trans>
              <span className="text-foreground font-medium">
                Signature fails
              </span>
              : ensure you verify against the{" "}
              <span className="text-foreground font-medium">raw body</span>{" "}
              exactly as received.
            </Trans>
          </li>
          <li>
            <Trans>
              <span className="text-foreground font-medium">No deliveries</span>
              : confirm your event filters match (wildcards supported).
            </Trans>
          </li>
        </ul>
      </Step>

      <Step title={t`Helpful links`}>
        <ul className="text-muted-foreground list-disc space-y-1 pl-4 text-xs leading-relaxed">
          {links.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className="text-foreground underline underline-offset-4 hover:opacity-90"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </Step>
    </>
  );
}
