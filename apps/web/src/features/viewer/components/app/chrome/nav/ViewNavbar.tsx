"use client";

import * as React from "react";
import { memo } from "react";
import Link from "next/link";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Menu } from "@hvelv/ui/components/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import { HeaderShell } from "@/components/layouts/HeaderShell";
import { ViewerBrandLockup, type Icon } from "@/features/organization";

export interface ViewerNavbarAction {
  id?: string | undefined;
  href?: string | undefined;
  label: string;
  icon?: React.ReactNode | undefined;
  onClick?: (() => void) | undefined;
  variant?: "default" | "ghost" | "outline" | "secondary" | undefined;
  iconOnly?: boolean | undefined;
  className?: string | undefined;
  isActive?: boolean | undefined;
  tooltip?: string | undefined;
  shortcut?: React.ReactNode | undefined;
  disabled?: boolean | undefined;
  hidden?: boolean | undefined;
  node?: React.ReactNode | undefined;
}

interface ViewNavbarProps {
  logo?:
    | {
        product: boolean;
        icon?: Icon | undefined;
        name?: string | undefined;
        href?: string | undefined;
        alt?: string | undefined;
      }
    | undefined;
  actions?: ViewerNavbarAction[] | undefined;
  mobileMenuButton?:
    | {
        onClick: () => void;
        label?: string | undefined;
      }
    | undefined;
  className?: string | undefined;
  containerClassName?: string | undefined;
  badge?: React.ReactNode | undefined;
}

function NavbarBrand({ logo }: { logo: NonNullable<ViewNavbarProps["logo"]> }) {
  if (logo.product) {
    return <ViewerBrandLockup product href={logo.href} label={logo.alt} />;
  }

  return (
    <ViewerBrandLockup
      name={logo.name}
      icon={logo.icon}
      href={logo.href}
      label={logo.alt}
    />
  );
}

function ViewNavbarComponent({
  logo,
  actions = [],
  mobileMenuButton,
  className,
  containerClassName,
  badge,
}: ViewNavbarProps) {
  const { t } = useLingui();
  return (
    <HeaderShell
      as="nav"
      className={className}
      containerClassName={containerClassName}
      aria-label={t`Viewer navigation`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {logo ? <NavbarBrand logo={logo} /> : null}
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {badge && <div className="flex items-center">{badge}</div>}
        {actions.map((action) => {
          if (action.hidden) return null;

          const content = (
            <>
              {action.icon}
              {!action.icon && action.label}
            </>
          );

          const actionKey = action.id ?? `${action.href ?? ""}-${action.label}`;

          if (action.node) {
            return (
              <React.Fragment key={actionKey}>{action.node}</React.Fragment>
            );
          }

          if (action.href) {
            const linkElement = (
              <Link
                key={actionKey}
                href={action.href}
                className={cn(
                  "focus-visible:border-ring focus-visible:ring-ring/80 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50 bg-muted text-foreground flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-all outline-none focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-50 has-[>svg]:px-2.5 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
                  action.className,
                )}
              >
                {content}
              </Link>
            );

            if (action.tooltip) {
              return (
                <Tooltip key={actionKey}>
                  <TooltipTrigger asChild>{linkElement}</TooltipTrigger>
                  <TooltipContent shortcut={action.shortcut}>
                    <p>{action.tooltip}</p>
                  </TooltipContent>
                </Tooltip>
              );
            }

            return linkElement;
          }

          const forceShowLabel = action.label === "Ask a Question";
          const iconOnly = action.iconOnly === true && !forceShowLabel;

          return (
            <Button
              key={actionKey}
              variant={action.variant || "ghost"}
              onClick={action.onClick}
              disabled={action.disabled || action.isActive}
              icon={iconOnly || forceShowLabel ? action.icon : undefined}
              text={
                iconOnly ? undefined : forceShowLabel ? action.label : content
              }
              aria-label={iconOnly ? action.label : undefined}
              tooltip={action.tooltip}
              shortcut={action.shortcut}
              className={action.className}
            />
          );
        })}

        {mobileMenuButton && (
          <Button
            variant="outline"
            size="icon"
            onClick={mobileMenuButton.onClick}
            className="lg:hidden"
            aria-label={mobileMenuButton.label || t`Open menu`}
            icon={<Menu className="size-5" />}
          />
        )}
      </div>
    </HeaderShell>
  );
}

export const ViewNavbar = memo(ViewNavbarComponent);
ViewNavbar.displayName = "ViewNavbar";
