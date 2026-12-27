import type { ReactNode } from "react";

import type { NavEntry } from "@/components/layouts";

export type SettingsNavEntry = {
  id: string;
  label: string;
  href: string;
  icon: ReactNode;
  badge?: string | undefined;
  className?: string | undefined;
};

export function toNavigationItems(
  items: SettingsNavEntry[],
  activeId: string,
): NavEntry[] {
  return items.map((item) => ({
    id: item.id,
    label: item.label,
    href: item.href,
    icon: item.icon,
    badge: item.badge,
    active: item.id === activeId,
    className: item.className,
  }));
}
