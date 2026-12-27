"use client";

import { useCallback, useSyncExternalStore } from "react";

import {
  getOrgChromeSnapshot,
  subscribeOrgChrome,
} from "@/features/organization/shared/identity/orgChrome.ts";
import type { OrgSummary } from "@/lib/types/organization";

export function useOrgChromeList(
  userId: string | undefined,
): OrgSummary[] | null {
  const getSnapshot = useCallback(
    () => (userId ? getOrgChromeSnapshot(userId) : null),
    [userId],
  );

  return useSyncExternalStore(subscribeOrgChrome, getSnapshot, () => null);
}
