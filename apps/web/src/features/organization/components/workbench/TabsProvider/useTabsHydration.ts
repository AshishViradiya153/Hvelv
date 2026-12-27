"use client";

import { useEffect, useLayoutEffect, useRef, type Dispatch } from "react";

import type { TabsAction } from "../../../shell/tabState";
import {
  markPinsStale,
  pinsSignature,
  pinsStorageKey,
  readPins,
  writePins,
} from "../../../shell/tabStore";
import type { TabsState } from "../../../shell/types";

/** Only pins are durable; a cross-tab storage event replaces pins only, never previews. */
export function useTabsHydration(params: {
  organizationSlug: string | null;
  storeKey: string | null;
  state: TabsState;
  dispatch: Dispatch<TabsAction>;
}) {
  const { organizationSlug, storeKey, state, dispatch } = params;

  const hydratedKey = useRef<string | null>(null);
  const lastWritten = useRef<string>("");

  useLayoutEffect(() => {
    if (!storeKey || !organizationSlug) {
      hydratedKey.current = null;
      lastWritten.current = "";
      dispatch({ type: "RESET", pinned: [] });
      return;
    }
    if (hydratedKey.current === storeKey) return;
    hydratedKey.current = storeKey;

    const pinned = markPinsStale(readPins(storeKey, organizationSlug));
    lastWritten.current = pinsSignature(pinned);
    dispatch({ type: "RESET", pinned });
  }, [dispatch, organizationSlug, storeKey]);

  useEffect(() => {
    if (!storeKey || !organizationSlug) return;
    if (hydratedKey.current !== storeKey) return;

    const serialized = pinsSignature(state.pinned);
    if (serialized === lastWritten.current) return;
    lastWritten.current = serialized;
    writePins(storeKey, organizationSlug, state.pinned);
  }, [organizationSlug, state.pinned, storeKey]);

  /** Mirror pin changes made in another browser tab. */
  useEffect(() => {
    if (!storeKey || !organizationSlug) return;

    const onStorage = (event: StorageEvent) => {
      if (event.key !== storeKey) return;
      const pinned = readPins(storeKey, organizationSlug);
      lastWritten.current = pinsSignature(pinned);
      dispatch({ type: "SYNC_PINS", pinned });
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [dispatch, organizationSlug, storeKey]);
}

export function usePinsStoreKey(
  userId: string | null,
  organizationId: string | null,
): string | null {
  // Keyed by organization id, not slug: a freed slug reused by a new org
  // must not inherit the previous org's pins.
  if (!userId || !organizationId) return null;
  return pinsStorageKey(userId, organizationId);
}
