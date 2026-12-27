"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import {
  Code,
  CreditCard,
  Files,
  Globe,
  HardDrive,
  Link2,
  Mail,
  Palette,
  Sliders,
  Stamp,
  Tags,
  Users,
  type LucideIcon,
} from "@hvelv/ui/components/icons";
import { SidebarGroup, SidebarMenu } from "@hvelv/ui/components/sidebar";

import { useOptionalOrg } from "@/features/organization/hooks/org/directory/useOrg";
import {
  DEV_WH_PAGE,
  NEW_FILES_PAGE,
  newFilesUrlFor,
  settingsPageUrl,
  settingsUrl,
} from "@/lib/utils/routes/settingsRoutes";

import {
  SidebarBackLink,
  SidebarHeading,
  SidebarLinkMenuItem,
} from "../SidebarParts";
import type { OrgNavOrg } from "./types";

interface SettingsSidebarNavProps {
  pathname: string;
  orgForNav: OrgNavOrg;
}

interface SettingsItem {
  icon: LucideIcon;
  label: string;
  href: string;
  isActive: boolean;
  tooltip: string;
  /** Any one of these permissions makes the item visible (server still enforces). */
  minRole?: "admin" | "owner" | undefined;
}

export function SettingsSidebarNav({
  pathname,
  orgForNav,
}: SettingsSidebarNavProps) {
  const { t } = useLingui();
  const org = useOptionalOrg();
  const can = org?.can;

  const backHref = orgForNav
    ? `/organization/${orgForNav.slug}`
    : "/organizations";
  const router = useRouter();
  const goBack = useCallback(() => {
    router.push(backHref);
  }, [router, backHref]);
  const stripTrailingSlash = (p: string) => p.replace(/\/$/, "");
  const isGeneralActive =
    stripTrailingSlash(pathname) === settingsUrl(orgForNav);

  const items: SettingsItem[] = [
    {
      icon: Sliders,
      label: t`General`,
      href: settingsUrl(orgForNav),
      isActive: isGeneralActive,
      tooltip: t`General`,
    },
    {
      icon: Users,
      label: t`Members`,
      href: settingsPageUrl(orgForNav, "members"),
      isActive: pathname.includes("/settings/members"),
      tooltip: t`Members`,
    },
    {
      icon: CreditCard,
      label: t`Billing and invoice`,
      href: settingsPageUrl(orgForNav, "billing"),
      isActive: pathname.includes("/settings/billing"),
      tooltip: t`Billing and invoice`,
    },
    {
      icon: Link2,
      label: t`Link Preset`,
      href: settingsPageUrl(orgForNav, "linkpreset"),
      isActive:
        pathname.includes("/settings/linkpreset") ||
        pathname.includes("/settings/linkPreset"),
      tooltip: t`Link Preset`,
      minRole: "admin",
    },
    {
      icon: Palette,
      label: t`Brand Kits`,
      href: settingsPageUrl(orgForNav, "brand-kits"),
      isActive: pathname.includes("/settings/brand-kits"),
      tooltip: t`Brand Kits`,
      minRole: "admin",
    },
    {
      icon: Mail,
      label: t`Email invitations`,
      href: settingsPageUrl(orgForNav, "invitations"),
      isActive: pathname.includes("/settings/invitations"),
      tooltip: t`Email invitations`,
      minRole: "admin",
    },
    {
      icon: Files,
      label: t`New files on links`,
      href: newFilesUrlFor(orgForNav),
      isActive: pathname.includes(`/settings/${NEW_FILES_PAGE}`),
      tooltip: t`Default for new files on dataroom links`,
      // Server enforces datarooms:manage + links:edit + links:protection;
      // sidebar visibility keys off the primary one.
      minRole: "admin",
    },
    {
      icon: Stamp,
      label: t`Watermark`,
      href: settingsPageUrl(orgForNav, "watermark"),
      isActive: pathname.includes("/settings/watermark"),
      tooltip: t`Watermark`,
      minRole: "admin",
    },
    {
      icon: Globe,
      label: t`Domain`,
      href: settingsPageUrl(orgForNav, "domain"),
      isActive: pathname.includes("/settings/domain"),
      tooltip: t`Domain`,
      minRole: "admin",
    },
    {
      icon: HardDrive,
      label: t`Storage`,
      href: settingsPageUrl(orgForNav, "storage"),
      isActive: pathname.includes("/settings/storage"),
      tooltip: t`Storage`,
      minRole: "admin",
    },
    {
      icon: Tags,
      label: t`Tags`,
      href: settingsPageUrl(orgForNav, "tags"),
      isActive: pathname.includes("/settings/tags"),
      tooltip: t`Tags`,
      minRole: "admin",
    },
    {
      icon: Code,
      label: t`Developers`,
      href: settingsPageUrl(orgForNav, DEV_WH_PAGE),
      isActive: pathname.includes("/settings/developers"),
      tooltip: t`Developers`,
      minRole: "admin",
    },
  ];

  return (
    <div className="space-y-2">
      <SidebarGroup className="gap-0.5">
        <SidebarBackLink href={backHref} label={t`Back`} onShortcut={goBack} />
        <SidebarHeading>{t`Settings`}</SidebarHeading>
        <SidebarMenu>
          {(can
            ? items.filter((item) => !item.minRole || can(item.minRole))
            : items
          ).map((item) => (
            <SidebarLinkMenuItem
              key={item.href}
              icon={item.icon}
              label={item.label}
              href={item.href}
              isActive={item.isActive}
              tooltip={item.tooltip}
            />
          ))}
        </SidebarMenu>
      </SidebarGroup>
    </div>
  );
}
