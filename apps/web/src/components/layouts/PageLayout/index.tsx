"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Badge } from "@hvelv/ui/components/badge";
import { NavMenu, NavMenuItem } from "@hvelv/ui/components/navMenu";
import { cn } from "@hvelv/ui/lib/utils";

import { ScaffoldContainer, ScaffoldSection } from "../Scaffold";
import { PageHeader } from "./PageHeader";

export interface NavEntry {
  id?: string | undefined;
  label: string;
  href?: string | undefined;
  icon?: ReactNode | undefined;
  badge?: string | undefined;
  active?: boolean | undefined;
  className?: string | undefined;
}

function NavigationItemRenderer({
  item,
  isActive,
}: {
  item: NavEntry;
  isActive: boolean;
}) {
  if (!item.href) return null;

  return (
    <NavMenuItem active={isActive} className={item.className}>
      <Link
        href={item.href}
        className={cn(
          "inline-flex items-center gap-2",
          isActive && "text-foreground",
        )}
      >
        {item.icon && <span>{item.icon}</span>}
        {item.label}
        {item.badge && <Badge variant="default">{item.badge}</Badge>}
      </Link>
    </NavMenuItem>
  );
}

export interface PageLayoutProps {
  children?: ReactNode | undefined;
  title?: string | ReactNode | undefined;
  subtitle?: string | ReactNode | undefined;
  icon?: ReactNode | undefined;
  primaryActions?: ReactNode | undefined;
  secondaryActions?: ReactNode | undefined;
  navigationItems?: NavEntry[] | undefined;
  navigationActions?: ReactNode | undefined;
  className?: string | undefined;
  size?: "default" | "full" | "large" | "small" | undefined;
  isCompact?: boolean | undefined;
  isWidthFull?: boolean | undefined;
  scaffoldSectionClassName?: string | undefined;
  scaffoldContainerClassName?: string | undefined;
}

const PageLayout = ({
  children,
  title,
  subtitle,
  icon,
  primaryActions,
  secondaryActions,
  navigationItems = [],
  navigationActions,
  className,
  size = "default",
  isCompact = false,
  isWidthFull = true,
  scaffoldContainerClassName,
  scaffoldSectionClassName,
}: PageLayoutProps) => {
  const pathname = usePathname();

  return (
    <div
      className={cn(
        "flex h-full min-h-full w-full flex-1 flex-col items-stretch",
        className,
      )}
    >
      <ScaffoldContainer
        size={size}
        className={cn(
          "mx-auto w-full",
          size === "full" &&
            (isCompact
              ? "max-w-none border-b pt-4"
              : "max-w-none border-b pt-3"),
          size === "small" && (isCompact ? "pt-4" : "pt-3"),
          navigationItems.length === 0 &&
            (size === "full" || size === "small") &&
            (isCompact ? "pb-4" : "pb-5"),
          scaffoldContainerClassName,
        )}
      >
        {(title || subtitle || primaryActions || secondaryActions) && (
          <PageHeader
            title={title}
            subtitle={subtitle}
            icon={icon}
            primaryActions={primaryActions}
            secondaryActions={secondaryActions}
            isCompact={isCompact}
          />
        )}

        {navigationItems.length > 0 && (
          <NavMenu
            className={cn(
              isCompact ? "mt-2" : "mt-4",
              size === "full" && "border-none",
            )}
          >
            {navigationItems.map((item) => {
              const isActive =
                item.active !== undefined
                  ? item.active
                  : pathname === item.href ||
                    (item.href != null &&
                      item.href.length > 0 &&
                      pathname.startsWith(`${item.href}/`));
              const itemId = item.id || item.label;

              return (
                <NavigationItemRenderer
                  key={itemId}
                  item={item}
                  isActive={isActive}
                />
              );
            })}
            {navigationActions ? (
              <div className="ml-auto flex items-center gap-2">
                {navigationActions}
              </div>
            ) : null}
          </NavMenu>
        )}
      </ScaffoldContainer>
      <ScaffoldSection
        isFullWidth={isWidthFull}
        className={cn("flex-1", scaffoldSectionClassName)}
      >
        {children}
      </ScaffoldSection>
    </div>
  );
};

export { PageLayout };
