"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import { LoadBar } from "@hvelv/ui/components/loadBar";

import { useStableCallback } from "@/hooks/useStableCallback";
import { bindNav, type NavSource } from "@/lib/navigation/navigationProgress";

const START_PROGRESS = 10;
const TRICKLE_CAP = 90;
const TRICKLE_INTERVAL_MS = 220;
const MIN_VISIBLE_MS = 250;
const NO_NAV_CANCEL_MS = 4_000;
const MAX_NAV_MS = 20_000;
const CANCEL_POLL_MS = 250;

const ROUTER_TRANSITION_EVENT = "hvelv:router-transition-start";

type Session = {
  source: NavSource;
  href: string;
  startedAt: number;
  minVisibleUntil: number;
};

function ProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Include search: popstate starts the bar for search-only changes, so
  // completion must key on the full committed URL or the bar trickles
  // until the 4s no-nav cancel.
  const routeKey = `${pathname}?${searchParams.toString()}`;

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  const sessionRef = useRef<Session | null>(null);
  const progressRef = useRef(0);
  const trickleRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRouteRef = useRef(routeKey);
  const lastHistoryRouteRef = useRef<string | null>(null);

  const clearTimers = useStableCallback(() => {
    if (trickleRef.current) {
      clearInterval(trickleRef.current);
      trickleRef.current = null;
    }
    if (cancelRef.current) {
      clearTimeout(cancelRef.current);
      cancelRef.current = null;
    }
  });

  const complete = useStableCallback(() => {
    if (!sessionRef.current) return;
    clearTimers();
    sessionRef.current = null;
    setProgress(100);
    hideRef.current = setTimeout(() => setBusy(false), 250);
  });

  const tickTrickle = useStableCallback(() => {
    const next = Math.min(
      TRICKLE_CAP,
      progressRef.current + (TRICKLE_CAP - progressRef.current) * 0.06 + 0.6,
    );
    progressRef.current = next;
    setProgress(next);
  });

  const scheduleCancel = useStableCallback(() => {
    if (cancelRef.current) clearTimeout(cancelRef.current);
    const tick = () => {
      const session = sessionRef.current;
      if (!session) return;
      const now = Date.now();
      if (now < session.minVisibleUntil) {
        cancelRef.current = setTimeout(tick, CANCEL_POLL_MS);
        return;
      }
      const elapsed = now - session.startedAt;
      const urlChanged = session.href !== window.location.href;
      if (urlChanged) {
        // A real navigation is in flight: URL updated, awaiting route commit.
        if (elapsed < MAX_NAV_MS) {
          cancelRef.current = setTimeout(tick, CANCEL_POLL_MS);
          return;
        }
      } else if (elapsed < NO_NAV_CANCEL_MS) {
        // Nothing has moved: either a slow first fetch (URL changes only once
        // the server payload lands) or a click that never navigated.
        cancelRef.current = setTimeout(tick, CANCEL_POLL_MS);
        return;
      }
      complete();
    };
    cancelRef.current = setTimeout(tick, CANCEL_POLL_MS);
  });

  const start = useStableCallback((source: NavSource) => {
    if (hideRef.current) {
      clearTimeout(hideRef.current);
      hideRef.current = null;
    }
    const now = Date.now();
    if (sessionRef.current) {
      sessionRef.current = {
        ...sessionRef.current,
        source,
        href: window.location.href,
        startedAt: now,
        minVisibleUntil: now + MIN_VISIBLE_MS,
      };
      scheduleCancel();
      return;
    }
    sessionRef.current = {
      source,
      href: window.location.href,
      startedAt: now,
      minVisibleUntil: now + MIN_VISIBLE_MS,
    };
    progressRef.current = START_PROGRESS;
    // Defer React state updates out of insertionEffect (Next.js router) to avoid
    // "useInsertionEffect must not schedule updates" warning.
    queueMicrotask(() => {
      setBusy(true);
      setProgress(START_PROGRESS);
    });
    trickleRef.current = setInterval(tickTrickle, TRICKLE_INTERVAL_MS);
    scheduleCancel();
  });

  const done = useStableCallback((source: NavSource) => {
    const session = sessionRef.current;
    if (!session) return;
    if (source === "auto" || session.source === source) complete();
  });

  useEffect(() => {
    bindNav({ start, done });
    lastHistoryRouteRef.current = `${window.location.pathname}${window.location.search}`;

    const onRouterTransition = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          href?: string | undefined;
          navigationType?: string | undefined;
        }>
      ).detail;
      const current = window.location.pathname;

      if (detail.href) {
        try {
          const next = new URL(detail.href, window.location.href);
          if (
            next.origin === window.location.origin &&
            next.pathname === current
          )
            return;
        } catch {
          // Fall through and show the bar for an opaque transition target.
        }
      }

      start(
        detail.navigationType === "back" || detail.navigationType === "forward"
          ? "popstate"
          : "click",
      );
    };

    const onPopState = () => {
      const next = `${window.location.pathname}${window.location.search}`;
      if (next === lastHistoryRouteRef.current) return;
      lastHistoryRouteRef.current = next;
      start("popstate");
    };

    window.addEventListener(ROUTER_TRANSITION_EVENT, onRouterTransition);
    window.addEventListener("popstate", onPopState);

    return () => {
      bindNav(null);
      clearTimers();
      sessionRef.current = null;
      if (hideRef.current) clearTimeout(hideRef.current);
      window.removeEventListener(ROUTER_TRANSITION_EVENT, onRouterTransition);
      window.removeEventListener("popstate", onPopState);
    };
  }, [clearTimers, start, done]);

  useEffect(() => {
    if (lastRouteRef.current === routeKey) return;
    lastRouteRef.current = routeKey;
    if (sessionRef.current) done("auto");
  }, [routeKey, done]);

  return <LoadBar busy={busy} progress={progress} />;
}

export function NavProgress() {
  return <ProgressBar />;
}
