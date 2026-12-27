"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";

import { useCurrentUser } from "@/features/auth";
import { useOptionalOrgIdentity } from "@/features/organization";
import { useSearchQueryString } from "@/hooks/layout/useRouteConfig";

import { useTabLabelResolver } from "../../../shell/tabLabels";
import {
  EMPTY_TABS_STATE,
  orderedTabs,
  tabsReducer,
} from "../../../shell/tabState";
import { readTabBarVisible, writeTabBarVisible } from "../../../shell/tabStore";
import { orgSlugFromPathname } from "../../../shell/tabTarget";
import type { ResolvedLabel, Tab } from "../../../shell/types";
import type { TabChrome, TabsView } from "./tabsContext";
import { useTabsActions, type NavSnapshot } from "./useTabsActions";
import { usePinsStoreKey, useTabsHydration } from "./useTabsHydration";
import { useTabsRouteSync } from "./useTabsRouteSync";

export function useTabsProviderState() {
  const pathname = usePathname();
  const search = useSearchQueryString();
  const router = useRouter();
  const organizationSlug = orgSlugFromPathname(pathname);
  const { data: user } = useCurrentUser();
  const userId = user?.id ?? null;
  const organizationId = useOptionalOrgIdentity()?.organizationId ?? null;

  const storeKey = usePinsStoreKey(userId, organizationId);
  const labelSession =
    userId && organizationSlug ? `${userId}:${organizationSlug}` : null;

  const [state, dispatch] = useReducer(tabsReducer, EMPTY_TABS_STATE);
  const [tabBarVisible, setTabBarVisible] = useState(readTabBarVisible);

  const stateRef = useRef(state);
  const navRef = useRef<NavSnapshot>({ pathname, search, router });

  useLayoutEffect(() => {
    stateRef.current = state;
  }, [state]);

  useLayoutEffect(() => {
    navRef.current = { pathname, search, router };
  }, [pathname, search, router]);

  useTabsHydration({
    organizationSlug,
    storeKey,
    state,
    dispatch,
  });

  useTabsRouteSync({ organizationSlug, pathname, search, dispatch });

  const applyLabels = useMemo(
    () => (labels: Record<string, ResolvedLabel>) => {
      dispatch({ type: "RESOLVE_LABELS", labels });
    },
    [dispatch],
  );

  useTabLabelResolver({
    sessionKey: labelSession,
    tabs: useMemo(() => orderedTabs(state), [state]),
    applyLabels,
  });

  const { actions, toggleTabBarVisible } = useTabsActions({
    stateRef,
    navRef,
    dispatch,
    setTabBarVisible,
  });

  useEffect(() => {
    writeTabBarVisible(tabBarVisible);
  }, [tabBarVisible]);

  const tabChrome = useMemo(
    (): TabChrome => ({ tabBarVisible, toggleTabBarVisible }),
    [tabBarVisible, toggleTabBarVisible],
  );

  const tabsView = useMemo((): TabsView => {
    const tabs: Tab[] = [...state.pinned, ...state.previews];
    return {
      pinned: state.pinned,
      previews: state.previews,
      tabs,
      activeHref: state.activeHref,
    };
  }, [state]);

  return { tabsView, actions, tabChrome };
}
