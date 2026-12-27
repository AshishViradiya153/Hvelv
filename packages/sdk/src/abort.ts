import { HvelvAbortError } from "./errors.js";

export function abortError(signal: AbortSignal | undefined): HvelvAbortError {
  return new HvelvAbortError("Request aborted.", {
    cause: signal?.reason,
  });
}

export function sleep(
  ms: number,
  signal: AbortSignal | undefined,
): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError(signal));
      return;
    }
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      cleanup();
      reject(abortError(signal));
    };
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

interface TimeoutSignal {
  signal: AbortSignal;
  timedOut: () => boolean;
  clearTimer: () => void;
  cleanup: () => void;
}

export function createTimeoutSignal(
  parent: AbortSignal | undefined,
  timeoutMs: number,
): TimeoutSignal {
  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error("Hvelv request timed out."));
    }, timeoutMs);
  }
  const onAbort = () => controller.abort(parent?.reason);
  if (parent) {
    if (parent.aborted) onAbort();
    else parent.addEventListener("abort", onAbort, { once: true });
  }
  const clearTimer = () => {
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    clearTimer,
    cleanup: () => {
      clearTimer();
      parent?.removeEventListener("abort", onAbort);
    },
  };
}
