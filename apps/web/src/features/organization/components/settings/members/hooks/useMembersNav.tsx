"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { Mail, MailCheck, Users } from "@hvelv/ui/components/icons";

import { settingsTabUrl } from "@/lib/utils/routes/settingsRoutes";

import type { SettingsNavEntry } from "../../nav/settingsNav";

export function useMembersNav({
  slug,
  canManageMembers,
  canManageRoles,
  pendingCount = 0,
  incomingCount = 0,
  incomingCountError = false,
}: {
  slug: string;
  canManageMembers: boolean;
  canManageRoles?: boolean | undefined;
  pendingCount?: number | undefined;
  incomingCount?: number | undefined;
  incomingCountError?: boolean | undefined;
}): SettingsNavEntry[] {
  const { t } = useLingui();

  return useMemo(
    () => [
      {
        id: "members",
        label: t`Members`,
        href: settingsTabUrl(slug, "members", "members"),
        icon: <Users className="h-4 w-4" />,
      },
      {
        id: "incoming",
        label: t`Incoming`,
        href: settingsTabUrl(slug, "members", "incoming"),
        icon: <MailCheck className="h-4 w-4" />,
        // A failed count shows a marker, never a silent zero.
        badge: incomingCountError
          ? "!"
          : incomingCount > 0
            ? incomingCount.toString()
            : undefined,
      },
      ...(canManageMembers || canManageRoles
        ? [
            {
              id: "pending",
              label: t`Pending`,
              href: settingsTabUrl(slug, "members", "pending"),
              icon: <Mail className="h-4 w-4" />,
              badge: pendingCount > 0 ? pendingCount.toString() : undefined,
            },
          ]
        : []),
    ],
    [
      canManageMembers,
      canManageRoles,
      incomingCount,
      incomingCountError,
      pendingCount,
      slug,
      t,
    ],
  );
}
