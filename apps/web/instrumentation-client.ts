/** Keep in sync with the listener in components/providers/NavProgress.tsx. */
const ROUTER_TRANSITION_EVENT = "hvelv:router-transition-start";

export function onRouterTransitionStart(
  href: string,
  navigationType: string,
  event?: {
    prefetchIntent?: "full" | "auto" | "none" | null | undefined;
    fromRoutes?: string[] | undefined;
  },
): void {
  if (typeof window !== "undefined") {
    let normalizedHref = href;
    try {
      normalizedHref = new URL(href, window.location.href).href;
    } catch {
      // Keep the raw href; the listener tolerates unparseable values.
    }
    window.dispatchEvent(
      new CustomEvent(ROUTER_TRANSITION_EVENT, {
        detail: {
          href: normalizedHref,
          navigationType,
          prefetchIntent: event?.prefetchIntent ?? null,
        },
      }),
    );
  }
}
