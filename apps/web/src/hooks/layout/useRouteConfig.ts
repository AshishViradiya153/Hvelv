"use client";

import { useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export function useSearchQueryString(): string {
  return useSearchParams().toString();
}

type SidebarType = "organization" | "hidden";

export interface RouteShell {
  sidebarType: SidebarType;
  shouldShowSidebar: boolean;
  isAccount: boolean;
  isAppShell: boolean;
  pathname: string;
}

export function useRouteConfig(): RouteShell {
  const pathname = usePathname();

  return useMemo((): RouteShell => {
    if (
      pathname.startsWith("/organization/") ||
      pathname === "/members" ||
      pathname === "/org-settings"
    ) {
      return {
        sidebarType: "organization",
        shouldShowSidebar: true,
        isAccount: false,
        isAppShell: false,
        pathname,
      };
    }

    if (pathname.startsWith("/account")) {
      return {
        sidebarType: "hidden",
        shouldShowSidebar: false,
        isAccount: true,
        isAppShell: true,
        pathname,
      };
    }

    if (pathname === "/organizations") {
      return {
        sidebarType: "hidden",
        shouldShowSidebar: false,
        isAccount: false,
        isAppShell: true,
        pathname,
      };
    }

    if (pathname === "/new") {
      return {
        sidebarType: "hidden",
        shouldShowSidebar: false,
        isAccount: false,
        isAppShell: false,
        pathname,
      };
    }

    if (
      pathname.startsWith("/log-in") ||
      pathname.startsWith("/sign-up") ||
      pathname.startsWith("/forgot-password") ||
      pathname.startsWith("/reset-password") ||
      pathname.startsWith("/welcome") ||
      pathname === "/"
    ) {
      return {
        sidebarType: "hidden",
        shouldShowSidebar: false,
        isAccount: false,
        isAppShell: false,
        pathname,
      };
    }

    return {
      sidebarType: "hidden",
      shouldShowSidebar: false,
      isAccount: false,
      isAppShell: false,
      pathname,
    };
  }, [pathname]);
}
