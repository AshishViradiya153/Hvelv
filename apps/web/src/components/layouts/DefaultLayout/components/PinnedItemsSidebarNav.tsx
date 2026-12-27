"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useLingui } from "@lingui/react/macro";

import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@hvelv/ui/components/sidebar";

import { SidebarCollapsibleSection, SidebarLinkMenuItem } from "./SidebarParts";

export type PinnedNavLink = {
  id: string;
  name: string;
  href: string;
};

type PinnedItemsSidebarNavProps = {
  isCollapsed: boolean;
  pathname: string;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  pinnedItems: PinnedNavLink[];
  label: string;
  icon: ReactNode;
  allIcon: React.ComponentType<{ className?: string | undefined }>;
  allHref: string;
  contentKey: string;
  renderEmpty?: (() => ReactNode) | undefined;
  isActive?: boolean | undefined;
  collapsedLabel?: string | undefined;
};

function LetterLeading({ name }: { name: string }) {
  const trimmed = name.trim();
  const firstWord = trimmed.split(/\s+/).filter(Boolean)[0];
  const initial = firstWord?.[0]?.toUpperCase() ?? "?";

  return (
    <span
      className="bg-muted text-foreground inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm text-xs leading-none font-semibold"
      aria-hidden
    >
      {initial}
    </span>
  );
}

export function PinnedItemsSidebarNav({
  isCollapsed,
  pathname,
  isExpanded,
  onToggleExpanded,
  pinnedItems,
  label,
  icon,
  allIcon,
  allHref,
  contentKey,
  renderEmpty,
  isActive = false,
  collapsedLabel,
}: PinnedItemsSidebarNavProps) {
  const { t } = useLingui();

  if (pinnedItems.length === 0) {
    return <>{renderEmpty?.() ?? null}</>;
  }

  if (isCollapsed) {
    return (
      <div>
        <SidebarMenuItem>
          <SidebarMenuButton
            asChild
            isActive={isActive}
            tooltip={collapsedLabel ?? label}
          >
            <Link href={allHref} aria-label={collapsedLabel ?? label}>
              {icon}
              <span className="sidebar-text">{label}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </div>
    );
  }

  return (
    <SidebarCollapsibleSection
      leading={icon}
      label={label}
      isExpanded={isExpanded}
      onToggle={onToggleExpanded}
      contentKey={contentKey}
    >
      <SidebarLinkMenuItem
        icon={allIcon}
        label={t`All`}
        href={allHref}
        isActive={pathname === allHref}
        tooltip={t`All`}
      />
      {pinnedItems.map((item) => (
        <SidebarLinkMenuItem
          key={item.id}
          leading={<LetterLeading name={item.name} />}
          label={item.name}
          href={item.href}
          isActive={pathname.startsWith(item.href)}
          tooltip={item.name}
        />
      ))}
    </SidebarCollapsibleSection>
  );
}
