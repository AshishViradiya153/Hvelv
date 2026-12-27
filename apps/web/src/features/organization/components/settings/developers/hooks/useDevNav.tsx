"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { KeyRound, Webhook } from "@hvelv/ui/components/icons";

import { devKeysUrl, devWhUrl } from "@/lib/utils/routes/settingsRoutes";

import type { SettingsNavEntry } from "../../nav/settingsNav";

export type DevTab = "webhooks" | "api-keys";

export function useDevNav(slug: string): SettingsNavEntry[] {
  const { t } = useLingui();

  return useMemo(
    () => [
      {
        id: "webhooks",
        label: t`Webhooks`,
        href: devWhUrl(slug),
        icon: <Webhook className="h-4 w-4" />,
      },
      {
        id: "api-keys",
        label: t`API keys`,
        href: devKeysUrl(slug),
        icon: <KeyRound className="h-4 w-4" />,
      },
    ],
    [slug, t],
  );
}
