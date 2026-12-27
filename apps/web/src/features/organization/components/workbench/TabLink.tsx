"use client";

import { useCallback, type MouseEvent, type ReactNode } from "react";

import { tabHref } from "../../shell/tabTarget";
import { toTabLabel, type TabTarget } from "../../shell/types";
import { useTabActions } from "./TabsProvider";

interface TabLinkProps {
  organizationSlug: string;
  target: TabTarget;
  children: ReactNode;
  className?: string | undefined;
  /** Optional: the tab bar resolves names from its own batched endpoint. */
  name?: string | null | undefined;
  icon?: string | undefined;
}

/** The href is derived from the target, so identity cannot disagree with the link. */
export function TabLink({
  organizationSlug,
  target,
  children,
  className,
  name,
  icon,
}: TabLinkProps) {
  const { openTab } = useTabActions();
  const href = tabHref(organizationSlug, target);

  const open = useCallback(
    (pin: boolean) => {
      openTab({
        organizationSlug,
        target,
        pin,
        label: toTabLabel(name, icon),
      });
    },
    [icon, name, openTab, organizationSlug, target],
  );

  const onClick = useCallback(
    (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return;
      }
      e.preventDefault();
      if (e.detail > 1) return;
      open(false);
    },
    [open],
  );

  const onDoubleClick = useCallback(
    (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return;
      }
      e.preventDefault();
      open(true);
    },
    [open],
  );

  return (
    <a
      href={href}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      className={className}
    >
      {children}
    </a>
  );
}
