"use client";

import { Trans } from "@lingui/react/macro";

import { Info } from "@hvelv/ui/components/icons";

export function DuplicateSummary({ sourceName }: { sourceName: string }) {
  return (
    <div className="bg-muted/70 text-muted-foreground -mx-1 space-y-1 rounded-md px-2.5 py-2 text-xs">
      <div className="flex items-start gap-2">
        <Info className="mt-px size-3.5 shrink-0 opacity-60" />
        <div className="min-w-0 space-y-0.5">
          <p>
            <span className="text-foreground font-medium">{sourceName}</span>
            <span className="text-muted-foreground">
              {" · "}
              <Trans>Creates a new dataroom</Trans>
            </span>
          </p>
          <p>
            <Trans>
              Skips analytics, audit history, and visit data. Group members are
              included when you copy groups.
            </Trans>
          </p>
        </div>
      </div>
    </div>
  );
}
