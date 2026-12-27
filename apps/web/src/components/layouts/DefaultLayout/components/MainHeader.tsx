"use client";

import { usePathname } from "next/navigation";

import { Separator } from "@hvelv/ui/components/separator";
import { SidebarTrigger } from "@hvelv/ui/components/sidebar";

import {
  TabBar,
  WorkbenchTabBarToggle,
} from "@/features/organization/components/workbench/TabBar";
import {
  useTabChrome,
  useTabsView,
} from "@/features/organization/components/workbench/TabsProvider";
import { useBreadcrumbs } from "@/hooks/layout/useBreadcrumbs";
import { useRouteConfig } from "@/hooks/layout/useRouteConfig";

import { AppShellHeader } from "./AppShellHeader";
import { Breadcrumb } from "./Breadcrumb";

export function MainHeader() {
  const pathname = usePathname();
  const routeConfig = useRouteConfig();
  const { items: breadcrumbItems, shouldShow: shouldShowBreadcrumb } =
    useBreadcrumbs();
  const { tabBarVisible } = useTabChrome();
  const { tabs } = useTabsView();

  const showWorkbenchTabs =
    routeConfig.shouldShowSidebar && pathname.startsWith("/organization/");
  const hasWorkbenchTabs = tabs.length > 0;
  const showSidebarTrigger = routeConfig.shouldShowSidebar;
  const hasBreadcrumb = shouldShowBreadcrumb && breadcrumbItems.length > 0;

  if (routeConfig.isAppShell) {
    return <AppShellHeader />;
  }

  const shouldRender = routeConfig.shouldShowSidebar || shouldShowBreadcrumb;

  if (!shouldRender) {
    return null;
  }

  return (
    <header className="flex shrink-0 flex-col">
      <div className="flex items-center gap-1.5 px-2 py-1">
        {showSidebarTrigger ? (
          <div className="flex items-center gap-1.5">
            <SidebarTrigger className="-ms-1" />
            {hasBreadcrumb ? (
              <Separator
                orientation="vertical"
                className="me-2 data-[orientation=vertical]:h-4"
              />
            ) : null}
          </div>
        ) : null}

        <div className="min-w-0 flex-1 overflow-hidden">
          <Breadcrumb
            items={breadcrumbItems}
            shouldShow={shouldShowBreadcrumb}
          />
        </div>
        {showWorkbenchTabs ? <WorkbenchTabBarToggle /> : null}
      </div>
      {showWorkbenchTabs && tabBarVisible && hasWorkbenchTabs ? (
        <div className="border-border border-y">
          <TabBar />
        </div>
      ) : null}
    </header>
  );
}
