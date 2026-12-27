"use client";

import { useLingui } from "@lingui/react/macro";

import { Pin } from "@hvelv/ui/components/icons";

export function PinnedBadge() {
  const { t } = useLingui();

  return (
    <span className="text-muted-foreground inline-flex shrink-0 items-center gap-1">
      <Pin className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only">{t`Pinned to sidebar`}</span>
    </span>
  );
}
