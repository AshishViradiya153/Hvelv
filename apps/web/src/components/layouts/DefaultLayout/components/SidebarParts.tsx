"use client";

import type * as React from "react";
import Link from "next/link";

import {
  ArrowLeft,
  ChevronDownIcon,
  ChevronRightIcon,
} from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@hvelv/ui/components/sidebar";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";
import { cn } from "@hvelv/ui/lib/utils";

export function SidebarNavGroup({ children }: { children: React.ReactNode }) {
  return (
    <SidebarGroup className="gap-0.5">
      <SidebarMenu>{children}</SidebarMenu>
    </SidebarGroup>
  );
}

export function SidebarBackLink({
  href,
  label,
  onClick,
  onShortcut,
  className,
}: {
  href: string;
  label: string;
  onClick?: React.MouseEventHandler<HTMLAnchorElement> | undefined;
  onShortcut?: (() => void) | undefined;
  className?: string | undefined;
}) {
  useKeyboardShortcut(
    "r",
    () => {
      onShortcut?.();
    },
    { priority: 1, enabled: Boolean(onShortcut) },
  );
  return (
    <Link
      href={href}
      title={label}
      aria-label={label}
      {...(onClick !== undefined ? { onClick } : {})}
      className={cn(
        "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent/60",
        "inline-flex h-7 w-fit max-w-full items-center gap-1 rounded-md px-2 py-0.5",
        "text-xs font-medium transition-colors",
        "group-data-[collapsible=icon]:size-7 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0",
        className,
      )}
    >
      <ArrowLeft className="size-3 shrink-0" />
      <span className="sidebar-text truncate">{label}</span>
      {onShortcut ? (
        <KbdGroup className="hidden group-data-[collapsible=icon]:hidden md:inline-flex">
          <Kbd>R</Kbd>
        </KbdGroup>
      ) : null}
    </Link>
  );
}

export function SidebarHeading({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2 py-1.5 group-data-[collapsible=icon]:hidden">
      <p className="text-foreground sidebar-text truncate text-xs font-medium">
        {children}
      </p>
    </div>
  );
}

export function CollapsibleChevron({ isExpanded }: { isExpanded: boolean }) {
  return (
    <>
      {isExpanded ? (
        <div key="minus">
          <ChevronDownIcon className="h-3 w-3" />
        </div>
      ) : (
        <div key="plus">
          <ChevronRightIcon className="h-3 w-3" />
        </div>
      )}
    </>
  );
}

export function CollapsibleSectionContent({
  isExpanded,
  contentKey,
  children,
}: {
  isExpanded: boolean;
  contentKey: string;
  children: React.ReactNode;
}) {
  return (
    <>
      {isExpanded && (
        <div key={contentKey} className="overflow-hidden">
          {children}
        </div>
      )}
    </>
  );
}

export function SidebarCollapsibleSection({
  leading,
  label,
  isExpanded,
  onToggle,
  contentKey,
  children,
}: {
  leading?: React.ReactNode | undefined;
  label: string;
  isExpanded: boolean;
  onToggle: () => void;
  contentKey: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <SidebarMenuItem>
        <div className="w-full">
          <SidebarGroupLabel
            className="hover:bg-sidebar-accent/50 flex cursor-pointer items-center justify-between rounded-md px-2 py-1"
            onClick={onToggle}
          >
            <span className="flex min-w-0 items-center gap-2">
              {leading}
              <span className="sidebar-text truncate">{label}</span>
            </span>
            <CollapsibleChevron isExpanded={isExpanded} />
          </SidebarGroupLabel>
          <CollapsibleSectionContent
            isExpanded={isExpanded}
            contentKey={contentKey}
          >
            <SidebarMenu className="ml-4">{children}</SidebarMenu>
          </CollapsibleSectionContent>
        </div>
      </SidebarMenuItem>
    </div>
  );
}

export function SidebarLinkMenuItem({
  icon: Icon,
  leading,
  label,
  href,
  isActive,
  tooltip,
}: {
  icon?: React.ComponentType<{ className?: string | undefined }> | undefined;
  leading?: React.ReactNode | undefined;
  label: string;
  href: string;
  isActive: boolean;
  tooltip: string;
}) {
  return (
    <div>
      <SidebarMenuItem>
        <SidebarMenuButton asChild isActive={isActive} tooltip={tooltip}>
          {/* No speculative prefetch: dashboard routes run seed DB work
              per render; loading boundaries cover the click instead. */}
          <Link href={href} prefetch={false}>
            {leading ?? (Icon ? <Icon className="h-4 w-4 shrink-0" /> : null)}
            <span className="sidebar-text">{label}</span>
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </div>
  );
}
