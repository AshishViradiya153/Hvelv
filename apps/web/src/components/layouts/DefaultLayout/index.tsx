"use client";

import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { usePathname } from "next/navigation";

import {
  SidebarInset,
  SidebarProvider,
  useSidebar,
} from "@hvelv/ui/components/sidebar";
import { cn } from "@hvelv/ui/lib/utils";

import {
  SeedReadyContext,
  SeedReadySetterContext,
} from "@/components/providers/SeedReadyContext";
import { TrialCountdownBanner } from "@/features/billing";
import { TabsProvider } from "@/features/organization/components/workbench/TabsProvider";
import { useRouteConfig } from "@/hooks/layout/useRouteConfig";
import { useSidebarBehavior } from "@/hooks/layout/useSidebarBehavior";
import {
  isSidebarExpandedDefault,
  type SidebarBehavior,
} from "@/lib/sidebarBehavior";

import { AccountMobileNav, AccountSidebar } from "./components/AccountSidebar";
import { MainHeader } from "./components/MainHeader";
import { OrgSidebar } from "./components/OrgSidebar";
import { useAccountEntryTracking } from "./hooks/useBackNavigation";

function SidebarPreferenceSync({
  enabled,
  preferredState,
}: {
  enabled: boolean;
  preferredState: SidebarBehavior;
}) {
  const { setOpen, state } = useSidebar();
  const previousPreferredStateRef = useRef<SidebarBehavior>(preferredState);

  const syncSidebarState = useEffectEvent(() => {
    if (!enabled) return;

    if (preferredState === previousPreferredStateRef.current) return;

    const shouldBeOpen = isSidebarExpandedDefault(preferredState);
    const isCurrentlyOpen = state === "expanded";

    if (shouldBeOpen !== isCurrentlyOpen) {
      setOpen(shouldBeOpen);
    }

    previousPreferredStateRef.current = preferredState;
  });

  useEffect(() => {
    syncSidebarState();
  }, [enabled, preferredState]);

  return null;
}

type DefaultLayoutShellProps = PropsWithChildren;

const DefaultLayoutShell = ({ children }: DefaultLayoutShellProps) => {
  const routeConfig = useRouteConfig();
  const pathname = usePathname();
  const { isAccount, isAppShell, shouldShowSidebar, sidebarType } = routeConfig;
  const syncSidebar = shouldShowSidebar;
  const sidebarBehavior = useSidebarBehavior({
    enabled: syncSidebar,
  });

  useAccountEntryTracking(pathname);

  const defaultOpen = useMemo(() => {
    if (!syncSidebar) {
      return true;
    }
    return isSidebarExpandedDefault(sidebarBehavior);
  }, [syncSidebar, sidebarBehavior]);

  const main = (
    <main
      id="main-content"
      tabIndex={-1}
      className={cn("flex flex-1 flex-col", isAccount ? "p-0" : "gap-4 p-2")}
    >
      {children}
    </main>
  );

  return (
    <div>
      <TrialCountdownBanner />
      <TabsProvider>
        <SidebarProvider
          defaultOpen={defaultOpen}
          className="flex h-svh flex-col overflow-hidden"
        >
          <SidebarPreferenceSync
            enabled={syncSidebar}
            preferredState={sidebarBehavior}
          />
          <>
            {isAppShell ? (
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <MainHeader />
                <div
                  className={
                    isAccount
                      ? "relative flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row"
                      : "min-h-0 flex-1 overflow-hidden"
                  }
                >
                  {isAccount ? <AccountSidebar /> : null}
                  <SidebarInset className="@container relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                    <div
                      className={
                        isAccount
                          ? "max-md:pb-safe-mobile-nav min-h-0 flex-1 overflow-x-hidden overflow-y-auto md:pb-0"
                          : "min-h-0 flex-1 overflow-x-hidden overflow-y-auto"
                      }
                    >
                      {main}
                    </div>
                    {isAccount ? <AccountMobileNav /> : null}
                  </SidebarInset>
                </div>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 overflow-hidden">
                {shouldShowSidebar && sidebarType === "organization" && (
                  <OrgSidebar />
                )}
                <SidebarInset className="@container flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
                  <MainHeader />
                  {main}
                </SidebarInset>
              </div>
            )}
          </>
        </SidebarProvider>
      </TabsProvider>
    </div>
  );
};

const DefaultLayout = ({ children }: DefaultLayoutShellProps) => {
  return <DefaultLayoutShell>{children}</DefaultLayoutShell>;
};

export function DashboardShell({
  children,
  seedReady = false,
}: {
  children: React.ReactNode;
  seedReady?: boolean | undefined;
}) {
  const [ready, setReady] = useState(seedReady);

  return (
    <div className="h-full min-h-0 flex-1 basis-0">
      <SeedReadyContext.Provider value={ready}>
        <SeedReadySetterContext.Provider value={setReady}>
          <DefaultLayout>{children}</DefaultLayout>
        </SeedReadySetterContext.Provider>
      </SeedReadyContext.Provider>
    </div>
  );
}
