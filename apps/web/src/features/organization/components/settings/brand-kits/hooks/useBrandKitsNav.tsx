"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { Files, Plus } from "@hvelv/ui/components/icons";

import {
  orgSettingsUrl,
  settingsNewUrl,
} from "@/lib/utils/routes/settingsRoutes";

import type { SettingsNavEntry } from "../../nav/settingsNav";

export function useBrandKitsNav(slug: string): SettingsNavEntry[] {
  const { t } = useLingui();

  return useMemo(
    () => [
      {
        id: "manage",
        label: t`Manage`,
        href: orgSettingsUrl(slug, "brand-kits"),
        icon: <Files className="h-4 w-4" />,
      },
      {
        id: "create",
        label: t`Create`,
        href: settingsNewUrl(slug, "brand-kits"),
        icon: <Plus className="h-4 w-4" />,
      },
    ],
    [slug, t],
  );
}
