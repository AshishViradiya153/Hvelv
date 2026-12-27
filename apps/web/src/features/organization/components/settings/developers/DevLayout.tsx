"use client";

import { useMemo, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { PageLayout, type PageLayoutProps } from "@/components/layouts";

import { toNavigationItems } from "../nav/settingsNav";
import { useDevNav, type DevTab } from "./hooks/useDevNav";

export function DevLayout({
  slug,
  tab,
  primaryActions,
  secondaryActions,
  children,
}: {
  slug: string;
  tab: DevTab;
  primaryActions?: PageLayoutProps["primaryActions"] | undefined;
  secondaryActions?: PageLayoutProps["secondaryActions"] | undefined;
  children: ReactNode;
}) {
  const { t } = useLingui();
  const nav = useDevNav(slug);

  const subtitle = useMemo(
    () =>
      tab === "api-keys"
        ? t`Create and manage keys that authenticate calls to the REST API`
        : t`Establish webhook endpoints for notifications on asynchronous events`,
    [tab, t],
  );

  return (
    <PageLayout
      title={t`Developers`}
      subtitle={subtitle}
      size="small"
      scaffoldSectionClassName="w-full pt-2 pb-6"
      navigationItems={toNavigationItems(nav, tab)}
      primaryActions={primaryActions}
      secondaryActions={secondaryActions}
    >
      {children}
    </PageLayout>
  );
}
