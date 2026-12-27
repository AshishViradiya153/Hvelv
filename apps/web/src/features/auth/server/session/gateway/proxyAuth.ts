import { isAuthRoutePath } from "@/features/auth/shared/core/authRoutes.ts";

export type ProxyRoute = {
  isPublic: boolean;
  isProtected: boolean;
  isSessionRequired: boolean;
  isAuth: boolean;
  isWelcome: boolean;
  isOnboarding: boolean;
  isRoot: boolean;
};

const PROTECTED_ROUTE_PREFIXES = [
  "/organization",
  "/organizations",
  "/new",
  "/welcome",
] as const;

const SESSION_REQUIRED_PREFIXES = ["/account"] as const;
const PUBLIC_ROUTE_PREFIXES = ["/view"] as const;

function matchesRoutePrefix(
  pathname: string,
  routes: readonly string[],
): boolean {
  return routes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

export function proxyRoute(pathname: string): ProxyRoute {
  return {
    isPublic: matchesRoutePrefix(pathname, PUBLIC_ROUTE_PREFIXES),
    isProtected: matchesRoutePrefix(pathname, PROTECTED_ROUTE_PREFIXES),
    isSessionRequired: matchesRoutePrefix(pathname, SESSION_REQUIRED_PREFIXES),
    isAuth: isAuthRoutePath(pathname),
    isWelcome: matchesRoutePrefix(pathname, ["/welcome"]),
    isOnboarding: matchesRoutePrefix(pathname, ["/welcome/onboarding"]),
    isRoot: pathname === "/",
  };
}
