"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";

import { useSessionContext } from "@/features/auth/hooks/useSessionContext";
import {
  invalidateCacheWrites,
  setCachePrincipal,
} from "@/lib/indexeddb/scope";

// Mirrors lib/indexeddb/purge.ts; inlined to avoid importing its Dexie database.
const PURGE_CHANNEL = "hvelv-client-cache-purge";

function subscribeCachePurge(handler: () => void): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  try {
    const channel = new BroadcastChannel(PURGE_CHANNEL);
    const onMessage = (event: MessageEvent) => {
      if (event.data === "purge") handler();
    };
    channel.addEventListener("message", onMessage);
    return () => {
      channel.removeEventListener("message", onMessage);
      channel.close();
    };
  } catch {
    return () => {};
  }
}

/** Dexie is downloaded only when an identity actually changes or a purge lands. */
async function evictCatalogCaches(): Promise<void> {
  const { evictAllCatalogs } =
    await import("@/lib/local-first/catalogRegistry");
  evictAllCatalogs();
}

export function ClientCacheScope({ children }: { children: React.ReactNode }) {
  const { session, isLoading } = useSessionContext();
  const userId = session?.user.id ?? null;
  const organizationId = session?.session.activeOrganizationId ?? null;
  const queryClient = useQueryClient();
  const previousUserId = React.useRef<string | null | undefined>(undefined);
  const previousOrganizationId = React.useRef<string | null | undefined>(
    undefined,
  );
  React.useLayoutEffect(() => {
    if (isLoading) return;

    // Set the principal synchronously so the previous user's stamped entries are
    // unreadable before the Dexie reconcile chunk is even requested on a cold load.
    setCachePrincipal(userId);

    const previousUser = previousUserId.current;
    const previousOrganization = previousOrganizationId.current;
    const userChanged = previousUser !== undefined && previousUser !== userId;
    const organizationChanged =
      previousUser !== undefined &&
      previousOrganization !== undefined &&
      previousOrganization !== organizationId;
    if (userChanged) {
      invalidateCacheWrites();
      void queryClient.cancelQueries();
      queryClient.clear();
      void evictCatalogCaches();
    } else if (organizationChanged) {
      // Tenant is in every cache key, so a switch just re-fetches instead of clearing the cache.
      void queryClient.invalidateQueries();
      // Catalog identity maps are slug-keyed in memory: a slug reused by a
      // different org must not resolve the previous org's id/ETag.
      void import("@/lib/local-first/catalogRegistry")
        .then(({ evictAllCatalogs }) => evictAllCatalogs())
        .catch(() => undefined);
    }
    previousUserId.current = userId;
    previousOrganizationId.current = organizationId;
  }, [userId, organizationId, isLoading, queryClient]);

  React.useEffect(() => {
    return subscribeCachePurge(() => {
      invalidateCacheWrites();
      void queryClient.cancelQueries();
      queryClient.clear();
      void evictCatalogCaches();
    });
  }, [queryClient]);

  return children;
}
