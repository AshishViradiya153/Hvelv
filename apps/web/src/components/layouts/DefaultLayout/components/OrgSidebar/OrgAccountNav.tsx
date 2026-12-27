"use client";

import Link from "next/link";
import { Trans, useLingui } from "@lingui/react/macro";

import { AccountIcon } from "@hvelv/ui/components/icons/AccountIcon";
import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@hvelv/ui/components/sidebar";

import { isAccountPageActive } from "@/lib/utils/routes/accountNav";
import { accountRoutes } from "@/lib/utils/routes/accountRoutes";

import {
  SidebarCollapsibleSection,
  SidebarLinkMenuItem,
} from "../SidebarParts";
import type { AccountTabWithLabel } from "./types";

interface OrgAccountNavProps {
  isCollapsed: boolean;
  accountTabs: AccountTabWithLabel[];
  pathname: string;
  isExpanded: boolean;
  onToggle: () => void;
}

export function OrgAccountNav({
  isCollapsed,
  accountTabs,
  pathname,
  isExpanded,
  onToggle,
}: OrgAccountNavProps) {
  const { t } = useLingui();

  if (isCollapsed) {
    return (
      <div>
        <SidebarMenuItem>
          <SidebarMenuButton asChild tooltip={t`Account`}>
            <Link href={accountRoutes.profile}>
              <AccountIcon className="h-4 w-4" />
              <span className="sidebar-text">
                <Trans>Account</Trans>
              </span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </div>
    );
  }

  return (
    <SidebarCollapsibleSection
      leading={<AccountIcon className="h-4 w-4 shrink-0" />}
      label={t`Account`}
      isExpanded={isExpanded}
      onToggle={onToggle}
      contentKey="account-content"
    >
      {accountTabs.map((tab) => (
        <SidebarLinkMenuItem
          key={tab.href}
          icon={tab.icon}
          label={tab.label}
          href={tab.href}
          isActive={isAccountPageActive(pathname, tab.page)}
          tooltip={tab.label}
        />
      ))}
    </SidebarCollapsibleSection>
  );
}
