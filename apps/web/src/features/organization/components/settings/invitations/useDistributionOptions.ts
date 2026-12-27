"use client";

import { useLingui } from "@lingui/react/macro";

export type DistributionMode = "SINGLE_LINK" | "PER_RECIPIENT_LINK";

export function useDistributionOptions() {
  const { t } = useLingui();
  return [
    {
      value: "SINGLE_LINK" as const,
      title: t`Shared link for all`,
      description: t`Every recipient receives the same link URL.`,
    },
    {
      value: "PER_RECIPIENT_LINK" as const,
      title: t`Unique link per recipient`,
      description: t`Each recipient gets their own tracked link. Recommended for sensitive content.`,
    },
  ];
}
