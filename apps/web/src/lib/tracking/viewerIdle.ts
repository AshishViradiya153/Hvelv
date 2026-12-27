"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export const VIEWER_IDLE_THRESHOLD_MS = 60_000;

const THROTTLED_EVENTS: ReadonlySet<string> = new Set([
  "pointermove",
  "mousemove",
  "scroll",
]);
const THROTTLE_MS = 400;

interface ViewerIdleOptions {
  enabled?: boolean | undefined;
  threshold?: number | undefined;
  keepActive?: boolean | undefined;
}

export function useViewerIdle({
  enabled = true,
  threshold = VIEWER_IDLE_THRESHOLD_MS,
  keepActive = false,
}: ViewerIdleOptions = {}) {
  const [idleSince, setIdleSince] = useState<number | null>(null);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSignalRef = useRef(0);
  const idleSinceRef = useRef<number | null>(null);
  const hiddenRef = useRef(false);
  const liveRef = useRef({ enabled, threshold, keepActive });

  useEffect(() => {
    liveRef.current = { enabled, threshold, keepActive };
  }, [enabled, threshold, keepActive]);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const setIdle = useCallback((since: number | null) => {
    idleSinceRef.current = since;
    setIdleSince((prev) => (prev === since ? prev : since));
  }, []);

  const schedule = useCallback(() => {
    clearTimer();
    const {
      enabled: liveEnabled,
      threshold: liveThreshold,
      keepActive: liveKeepActive,
    } = liveRef.current;
    if (!liveEnabled || hiddenRef.current || liveKeepActive) return;
    timerRef.current = setTimeout(() => {
      const latest = liveRef.current;
      if (
        idleSinceRef.current == null &&
        latest.enabled &&
        !hiddenRef.current &&
        !latest.keepActive
      ) {
        setIdle(Date.now());
      }
    }, liveThreshold);
  }, [clearTimer, setIdle]);

  const signalActivity = useCallback(() => {
    if (!liveRef.current.enabled || hiddenRef.current) return;
    lastSignalRef.current = Date.now();
    if (idleSinceRef.current != null) {
      setIdle(null);
    }
    schedule();
  }, [schedule, setIdle]);

  const signalActivityFor = useCallback(
    (eventType: string) => {
      if (THROTTLED_EVENTS.has(eventType)) {
        const now = Date.now();
        if (now - lastSignalRef.current < THROTTLE_MS) return;
        lastSignalRef.current = now;
      }
      signalActivity();
    },
    [signalActivity],
  );

  const forceActive = !enabled || keepActive;
  const prevForceActiveRef = useRef(forceActive);
  useLayoutEffect(() => {
    if (prevForceActiveRef.current === forceActive) return;
    prevForceActiveRef.current = forceActive;
    setIdle(null);
  }, [forceActive, setIdle]);

  useEffect(() => {
    if (!enabled || !keepActive) return;
    clearTimer();
    lastSignalRef.current = Date.now();
  }, [enabled, keepActive, clearTimer]);

  useEffect(() => {
    if (!enabled || keepActive) return;
    lastSignalRef.current = Date.now();
    schedule();
    return clearTimer;
  }, [enabled, keepActive, threshold, schedule, clearTimer]);

  useEffect(() => {
    if (!enabled) {
      clearTimer();
      lastSignalRef.current = Date.now();
      return;
    }

    const onActivity = (event: Event) => signalActivityFor(event.type);
    const captureOptions: AddEventListenerOptions = { capture: true };
    const passiveOptions: AddEventListenerOptions = {
      capture: true,
      passive: true,
    };
    const subscriptions: Array<{
      type: string;
      opts: AddEventListenerOptions;
    }> = [
      { type: "pointerdown", opts: captureOptions },
      { type: "mousedown", opts: captureOptions },
      { type: "mousemove", opts: passiveOptions },
      { type: "pointermove", opts: passiveOptions },
      { type: "keydown", opts: captureOptions },
      { type: "keyup", opts: captureOptions },
      { type: "scroll", opts: passiveOptions },
      { type: "touchstart", opts: passiveOptions },
      { type: "click", opts: captureOptions },
      { type: "wheel", opts: passiveOptions },
    ];
    for (const { type, opts } of subscriptions) {
      document.addEventListener(type, onActivity, opts);
    }

    const onHidden = () => {
      hiddenRef.current = true;
      clearTimer();
    };
    const onVisible = () => {
      hiddenRef.current = false;
      const latest = liveRef.current;
      if (latest.keepActive || !latest.enabled) return;
      if (idleSinceRef.current == null) {
        lastSignalRef.current = Date.now();
        schedule();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") onVisible();
      else onHidden();
    };
    const onBlur = () => {
      if (document.visibilityState !== "visible") onHidden();
    };

    document.addEventListener("visibilitychange", onVisibility, captureOptions);
    window.addEventListener("focus", onVisible);
    window.addEventListener("blur", onBlur);
    window.addEventListener("pageshow", onVisible, captureOptions);

    if (document.visibilityState === "hidden") {
      hiddenRef.current = true;
      clearTimer();
    }

    return () => {
      for (const { type, opts } of subscriptions) {
        document.removeEventListener(type, onActivity, opts);
      }
      document.removeEventListener(
        "visibilitychange",
        onVisibility,
        captureOptions,
      );
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("pageshow", onVisible, captureOptions);
      clearTimer();
    };
  }, [enabled, schedule, clearTimer, setIdle, signalActivityFor]);

  return {
    isIdle: idleSince != null,
    idleSince,
    signalActivity,
  };
}
