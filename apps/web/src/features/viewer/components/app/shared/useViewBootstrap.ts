"use client";

import { useEffect, useEffectEvent, useMemo, useState } from "react";

import { useViewPreview } from "./useViewPreview";
import { safeInviteTokenFrom } from "./viewTypes";

export type ViewBootstrapResult<T> =
  { status: "ok"; data: T } | { status: "auth" } | { status: "error" };

type SearchParams = { [key: string]: string | string[] | undefined };

interface UseViewBootstrapOptions<T> {
  searchParams: SearchParams;
  isPreviewProp?: boolean | undefined;
  /** SSR/session-seeded payload (null when the client must load). */
  initialPayload: T | null;
  initialLoading:
    | boolean
    | ((ctx: { isPreview: boolean; needsAuthGate: boolean }) => boolean);
  /** Load identity builder (bucket segments preserved verbatim per surface). */
  loadKey: (ctx: {
    isPreview: boolean;
    previewToken: string | undefined;
    inviteToken: string | undefined;
  }) => string;
  /** Whether the auth gate applies to this surface when no session. */
  gateApplies: boolean;
  /** Session check; receives the resolved preview flag. */
  hasSession: (isPreview: boolean) => boolean;
  /** A-specific invite lock override (email-in-URL variant). */
  inviteEmailLocked?: boolean | undefined;
  /** Scope-reset flavor: B/D clear+reload on scope change; A only arms
   * loading until a payload/ssr exists. */
  resetMode: "always" | "untilPayload" | "none";
  /** A-only: SSR payload already satisfies the load. */
  ssrReady?: boolean | undefined;
  /** Extra clear runs inside the scope-reset block (D: authRequired). */
  onScopeReset?: (() => void) | undefined;
  /** Per-surface loader (owns shareInflightLoad key + classify). */
  load: (ctx: {
    isPreview: boolean;
    previewToken: string | undefined;
    inviteToken: string | undefined;
    loadKey: string;
  }) => Promise<ViewBootstrapResult<T>>;
  /** Custom result application (C completeViewAccess, D auth bounce). */
  applyResult?:
    | ((
        result: ViewBootstrapResult<T>,
        controls: {
          setViewPayload: (data: T | null) => void;
          setIsLoading: (loading: boolean) => void;
          setLoadFailed: (failed: boolean) => void;
        },
      ) => void)
    | undefined;
  /** Extra trigger gate; default derives from resetMode + payload state. */
  loadGate?:
    | ((ctx: { isPreview: boolean; viewPayload: T | null }) => boolean)
    | undefined;
  /** A defers the load to a microtask; others fire synchronously. */
  deferToMicrotask?: boolean | undefined;
}

/** Shared viewer bootstrap: preview/invite derivation, payload+loading+
 * failed state, scope-change reset, and the cancelled-fenced trigger
 * effect. Per-surface API calls and classification stay in `load`. */
export function useViewBootstrap<T>({
  searchParams,
  isPreviewProp = false,
  initialPayload,
  initialLoading,
  loadKey: loadKeyOption,
  gateApplies,
  hasSession,
  inviteEmailLocked: inviteEmailLockedOverride,
  resetMode,
  ssrReady = false,
  onScopeReset,
  load,
  applyResult,
  loadGate,
  deferToMicrotask = false,
}: UseViewBootstrapOptions<T>) {
  const { isPreview, previewToken } = useViewPreview(
    searchParams,
    isPreviewProp,
  );

  const inviteToken = useMemo(
    () => safeInviteTokenFrom(searchParams),
    [searchParams],
  );
  const inviteEmailLocked =
    inviteEmailLockedOverride ?? searchParams["inviteLocked"] === "1";

  const hasValidSession = hasSession(isPreview);
  const needsAuthGate = gateApplies && !hasValidSession;
  const loadKey = loadKeyOption({
    isPreview,
    previewToken,
    inviteToken,
  });

  const [viewPayload, setViewPayload] = useState<T | null>(
    () => initialPayload,
  );
  const [isLoading, setIsLoading] = useState(() =>
    typeof initialLoading === "function"
      ? initialLoading({ isPreview, needsAuthGate })
      : initialLoading,
  );
  const [loadFailed, setLoadFailed] = useState(false);

  // Scope reset (render-phase adjust pattern): a new load identity re-arms
  // loading; B/D also clear the stale payload, A keeps SSR payload visible.
  const loadScopeKey =
    resetMode === "untilPayload"
      ? `${loadKey}|${needsAuthGate}|${ssrReady}|${Boolean(viewPayload)}`
      : resetMode === "none"
        ? loadKey
        : `${loadKey}|${needsAuthGate}`;
  const [prevLoadScopeKey, setPrevLoadScopeKey] = useState(loadScopeKey);
  if (loadScopeKey !== prevLoadScopeKey) {
    setPrevLoadScopeKey(loadScopeKey);
    const willLoad =
      resetMode === "none"
        ? false
        : resetMode === "untilPayload"
          ? !needsAuthGate && !viewPayload && !ssrReady
          : !needsAuthGate;
    if (willLoad) {
      if (resetMode === "always") {
        setViewPayload(null);
      }
      setLoadFailed(false);
      setIsLoading(true);
      onScopeReset?.();
    }
  }

  const runLoad = useEffectEvent(() =>
    load({ isPreview, previewToken, inviteToken, loadKey }),
  );
  const runApply = useEffectEvent((result: ViewBootstrapResult<T>) => {
    if (applyResult) {
      applyResult(result, { setViewPayload, setIsLoading, setLoadFailed });
      return;
    }
    if (result.status === "ok") {
      setViewPayload(result.data);
      setLoadFailed(false);
    } else if (result.status === "auth") {
      // Default surfaces have no auth-bounce state; auth results only
      // occur where applyResult handles them (DocViewClient).
      setViewPayload(null);
      setLoadFailed(false);
    } else {
      setViewPayload(null);
      setLoadFailed(true);
    }
    setIsLoading(false);
  });

  const shouldLoad = loadGate
    ? loadGate({ isPreview, viewPayload })
    : resetMode === "untilPayload"
      ? !needsAuthGate && !viewPayload && !ssrReady
      : !needsAuthGate;

  useEffect(() => {
    if (!shouldLoad) return;
    let cancelled = false;
    const fire = () => {
      void runLoad().then((result) => {
        // Superseded ok results still land when nothing is loaded yet.
        if (cancelled && resetMode !== "untilPayload") return;
        if (cancelled && result.status !== "ok") return;
        runApply(result);
      });
    };
    if (deferToMicrotask) {
      queueMicrotask(fire);
    } else {
      fire();
    }
    return () => {
      cancelled = true;
    };
  }, [loadKey, needsAuthGate, shouldLoad, deferToMicrotask, resetMode]);

  return {
    viewPayload,
    setViewPayload,
    onViewDataReady: setViewPayload,
    isLoading,
    setIsLoading,
    loadFailed,
    setLoadFailed,
    needsAuthGate,
    hasValidSession,
    isPreview,
    previewToken,
    inviteToken,
    inviteEmailLocked,
  };
}
