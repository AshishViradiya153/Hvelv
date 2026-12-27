"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

const ACCOUNT_ENTRY_KEY = "hvelv:account-back-entry";

function isAccountPath(pathname: string): boolean {
  return pathname.startsWith("/account");
}

function storeAccountEntry(entry: string) {
  try {
    sessionStorage.setItem(ACCOUNT_ENTRY_KEY, entry);
  } catch {
    // Ignore storage errors (private mode, etc.).
  }
}

function readAccountEntry(): string | null {
  try {
    return sessionStorage.getItem(ACCOUNT_ENTRY_KEY);
  } catch {
    return null;
  }
}

function sameOriginReferrerPath(): string | null {
  try {
    const referrer = document.referrer;
    if (!referrer) return null;
    const url = new URL(referrer);
    if (url.origin !== window.location.origin) return null;
    return url.pathname;
  } catch {
    return null;
  }
}

/** Records the pre-Account page so "Back" never lands on Account; stays mounted across routes. */
export function useAccountEntryTracking(pathname: string): void {
  const prevPathnameRef = useRef<string | null>(null);
  const mountPathnameRef = useRef(pathname);

  useEffect(() => {
    const mountedPathname = mountPathnameRef.current;
    if (isAccountPath(mountedPathname)) {
      const referrer = sameOriginReferrerPath();
      if (referrer && !isAccountPath(referrer)) {
        storeAccountEntry(referrer);
      }
    }
  }, []);

  useEffect(() => {
    const prev = prevPathnameRef.current;
    if (prev !== null && prev !== pathname) {
      if (isAccountPath(pathname) && !isAccountPath(prev)) {
        storeAccountEntry(prev);
      }
    }
    prevPathnameRef.current = pathname;
  }, [pathname]);
}

/** Replaces the entry page (dropping Account); no-ops without an entry so the Link fallback navigates. */
export function useBackNavigation(
  fallbackHref?: string,
): (e?: React.MouseEvent<HTMLAnchorElement>) => void {
  const router = useRouter();

  return useCallback(
    (e?: React.MouseEvent<HTMLAnchorElement>) => {
      const entry = readAccountEntry();
      if (entry && !isAccountPath(entry)) {
        e?.preventDefault();
        router.replace(entry);
        return;
      }

      if (e || !fallbackHref) return;

      router.push(fallbackHref);
    },
    [router, fallbackHref],
  );
}
