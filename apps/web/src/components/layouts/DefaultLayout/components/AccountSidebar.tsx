"use client";

import type * as React from "react";
import Link from "next/link";
import { useLingui } from "@lingui/react/macro";

import { ArrowLeft } from "@hvelv/ui/components/icons";
import { Sidebar, SidebarContent } from "@hvelv/ui/components/sidebar";
import { cn } from "@hvelv/ui/lib/utils";

import { useAccountNav } from "../hooks/useAccountNav";
import { useBackNavigation } from "../hooks/useBackNavigation";
import {
  SidebarBackLink,
  SidebarLinkMenuItem,
  SidebarNavGroup,
} from "./SidebarParts";

const sidebarClass =
  "border-sidebar-border hidden h-full shrink-0 border-r md:flex";

function MobileNavTab({
  href,
  label,
  icon: Icon,
  isActive = false,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string | undefined }>;
  isActive?: boolean | undefined;
}) {
  return (
    <Link
      href={href}
      aria-current={isActive ? "page" : undefined}
      aria-label={label}
      className={cn(
        "flex flex-col items-center justify-center gap-0.5 px-1 py-2 text-xs leading-none font-medium transition-colors",
        isActive
          ? "text-primary"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon
        className={cn(
          "h-5 w-5 shrink-0",
          isActive ? "text-primary" : "text-muted-foreground",
        )}
      />
      <span className="max-w-full truncate">{label}</span>
    </Link>
  );
}

export function AccountSidebar({
  className,
  ...props
}: React.ComponentProps<typeof Sidebar>) {
  const { back, tabs } = useAccountNav();
  const handleBack = useBackNavigation(back.href);

  return (
    <Sidebar
      collapsible="none"
      className={cn(sidebarClass, className)}
      {...props}
    >
      <SidebarContent className="overflow-x-hidden">
        <div key="account-sidebar-nav" className="space-y-2">
          <div>
            <SidebarNavGroup>
              <SidebarBackLink
                href={back.href}
                label={back.label}
                onClick={handleBack}
                onShortcut={handleBack}
                className="mb-1"
              />
              {tabs.map((tab) => (
                <SidebarLinkMenuItem
                  key={tab.href}
                  icon={tab.icon}
                  label={tab.label}
                  href={tab.href}
                  isActive={tab.isActive}
                  tooltip={tab.tooltip}
                />
              ))}
            </SidebarNavGroup>
          </div>
        </div>
      </SidebarContent>
    </Sidebar>
  );
}

export function AccountMobileNav() {
  const { t } = useLingui();
  const { back, tabs } = useAccountNav();
  const handleBack = useBackNavigation();

  return (
    <nav
      aria-label={t`Account settings`}
      className={cn(
        "border-border bg-background/95 supports-backdrop-filter:backdrop-blur-sm",
        "fixed inset-x-0 bottom-0 z-40 border-t md:hidden",
        "pb-safe",
      )}
    >
      <div className="mx-auto grid h-14 max-w-lg grid-cols-5">
        <Link
          href={back.href}
          onClick={handleBack}
          aria-label={back.label}
          className={cn(
            "flex flex-col items-center justify-center gap-0.5 px-1 py-2 text-xs leading-none font-medium transition-colors",
            "text-muted-foreground hover:text-foreground",
          )}
        >
          <ArrowLeft className="h-5 w-5 shrink-0" />
          <span className="max-w-full truncate">{t`Back`}</span>
        </Link>
        {tabs.map((tab) => (
          <MobileNavTab
            key={tab.href}
            href={tab.href}
            label={tab.label}
            icon={tab.icon}
            isActive={tab.isActive}
          />
        ))}
      </div>
    </nav>
  );
}
