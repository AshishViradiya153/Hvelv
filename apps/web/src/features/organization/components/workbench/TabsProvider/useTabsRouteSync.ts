"use client";

import { useEffect, useRef, type Dispatch } from "react";

import type { TabsAction } from "../../../shell/tabState";
import { parseTabTarget, tabHref } from "../../../shell/tabTarget";
import { UNRESOLVED_LABEL } from "../../../shell/types";

/** Navigation creates an unresolved label on purpose: the URL knows the doc, not its name; OPEN is idempotent. */
export function useTabsRouteSync(params: {
  organizationSlug: string | null;
  pathname: string;
  search: string;
  dispatch: Dispatch<TabsAction>;
}) {
  const { organizationSlug, pathname, search, dispatch } = params;
  const lastRoute = useRef<string>("");

  useEffect(() => {
    if (!organizationSlug) return;

    const signature = `${pathname}?${search}`;
    if (lastRoute.current === signature) return;
    lastRoute.current = signature;

    const parsed = parseTabTarget(pathname, search);
    if (!parsed || parsed.slug !== organizationSlug) {
      dispatch({ type: "DEACTIVATE" });
      return;
    }

    dispatch({
      type: "OPEN",
      pin: false,
      tab: {
        href: tabHref(parsed.slug, parsed.target),
        organizationSlug: parsed.slug,
        target: parsed.target,
        label: UNRESOLVED_LABEL,
      },
    });
  }, [dispatch, organizationSlug, pathname, search]);
}
