"use client";

import { useCallback, useMemo, type Dispatch, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { isSameTabLocation } from "../../../shell/tabLocation";
import {
  canPinMore,
  orderedTabs,
  type TabsAction,
} from "../../../shell/tabState";
import { tabHref, targetKey } from "../../../shell/tabTarget";
import {
  UNRESOLVED_LABEL,
  type OpenTabRequest,
  type TabsState,
  type TabTarget,
} from "../../../shell/types";
import type { TabsActions } from "./tabsContext";

export type NavSnapshot = {
  pathname: string;
  search: string;
  router: ReturnType<typeof useRouter>;
};

export function useTabsActions(params: {
  stateRef: RefObject<TabsState>;
  navRef: RefObject<NavSnapshot>;
  dispatch: Dispatch<TabsAction>;
  setTabBarVisible: (updater: boolean | ((prev: boolean) => boolean)) => void;
}) {
  const { stateRef, navRef, dispatch, setTabBarVisible } = params;
  const { t } = useLingui();

  const openTab = useCallback(
    (input: OpenTabRequest) => {
      const { pathname, search, router } = navRef.current;
      const href = tabHref(input.organizationSlug, input.target);

      let pin = input.pin ?? false;
      if (pin && !canPinMore(stateRef.current)) {
        pin = false;
        toast.error(t`Pin limit reached. Unpin a tab to pin more.`);
      }

      dispatch({
        type: "OPEN",
        pin,
        tab: {
          href,
          organizationSlug: input.organizationSlug,
          target: input.target,
          label: input.label ?? UNRESOLVED_LABEL,
        },
      });

      if (isSameTabLocation(href, pathname, search)) return;
      router.push(href);
    },
    [dispatch, navRef, stateRef, t],
  );

  const closeTab = useCallback(
    (href: string) => {
      const state = stateRef.current;
      if (state.activeHref !== href) {
        dispatch({ type: "CLOSE", href });
        return;
      }
      // The active tab is about to disappear, so move the router with it.
      const before = orderedTabs(state);
      const index = before.findIndex((t) => t.href === href);
      const remaining = before.filter((t) => t.href !== href);
      const next = remaining[index]?.href ?? remaining[index - 1]?.href ?? null;

      dispatch({ type: "CLOSE", href });
      const { router, orgSlug } = navFor(navRef);
      if (next) router.push(next);
      else if (orgSlug) router.push(`/organization/${orgSlug}`);
    },
    [dispatch, navRef, stateRef],
  );

  const togglePin = useCallback(
    (href: string) => {
      const state = stateRef.current;
      const alreadyPinned = state.pinned.some((t) => t.href === href);
      if (!alreadyPinned && !canPinMore(state)) {
        toast.error(t`Pin limit reached. Unpin a tab to pin more.`);
        return;
      }
      dispatch({ type: "TOGGLE_PIN", href });
    },
    [dispatch, stateRef, t],
  );

  const activateTab = useCallback(
    (href: string) => {
      const { pathname, search, router } = navRef.current;
      dispatch({ type: "ACTIVATE", href });
      if (isSameTabLocation(href, pathname, search)) return;
      router.push(href);
    },
    [dispatch, navRef],
  );

  const renameTarget = useCallback(
    (target: TabTarget, name: string, icon?: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const trimmedIcon = icon?.trim();
      dispatch({
        type: "SET_LABELS",
        labels: {
          [targetKey(target)]: trimmedIcon
            ? { name: trimmed, icon: trimmedIcon }
            : { name: trimmed },
        },
      });
    },
    [dispatch],
  );

  const closeTabsForTrashedItems = useCallback(
    (input: {
      documentIds?: string[] | undefined;
      folderIds?: string[] | undefined;
    }) => {
      const trashed = new Set<string>();
      for (const id of input.documentIds ?? []) trashed.add(`document:${id}`);
      for (const id of input.folderIds ?? []) trashed.add(`folder:${id}`);
      if (trashed.size === 0) return;

      const state = stateRef.current;
      const doomed = orderedTabs(state)
        .filter((t) => trashed.has(targetKey(t.target)))
        .map((t) => t.href);
      if (doomed.length === 0) return;

      const doomedSet = new Set(doomed);
      const closingActive =
        state.activeHref !== null && doomedSet.has(state.activeHref);
      const list = orderedTabs(state);
      // Mirror the reducer: neighbour is chosen by the FIRST closed index
      // in the pre-close list, not the active tab's index.
      const firstClosedIndex = list.findIndex((t) => doomedSet.has(t.href));
      const remaining = list.filter((t) => !doomedSet.has(t.href));
      const next =
        remaining[firstClosedIndex]?.href ??
        remaining[firstClosedIndex - 1]?.href ??
        null;

      dispatch({ type: "CLOSE_MANY", hrefs: doomed });
      if (!closingActive) return;

      const { router, orgSlug } = navFor(navRef);
      if (next) router.push(next);
      else if (orgSlug) router.push(`/organization/${orgSlug}`);
    },
    [dispatch, navRef, stateRef],
  );

  const toggleTabBarVisible = useCallback(() => {
    setTabBarVisible((current) => !current);
  }, [setTabBarVisible]);

  const actions = useMemo(
    (): TabsActions => ({
      openTab,
      closeTab,
      togglePin,
      activateTab,
      reorderPinned: (from, to) =>
        dispatch({ type: "REORDER_PINNED", from, to }),
      reorderPreviews: (from, to) =>
        dispatch({ type: "REORDER_PREVIEWS", from, to }),
      renameTarget,
      closeTabsForTrashedItems,
    }),
    [
      openTab,
      closeTab,
      togglePin,
      activateTab,
      renameTarget,
      closeTabsForTrashedItems,
      dispatch,
    ],
  );

  return { actions, toggleTabBarVisible };
}

function navFor(navRef: RefObject<NavSnapshot>) {
  const parts = navRef.current.pathname.split("/").filter(Boolean);
  return {
    router: navRef.current.router,
    orgSlug: parts[0] === "organization" ? (parts[1] ?? null) : null,
  };
}
