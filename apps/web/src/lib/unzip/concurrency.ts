import "server-only";

export function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? new Error("Extraction cancelled");
}

type OrderedGate<T> = {
  wait: (key: T) => Promise<void>;
  release: (key: T) => void;
  releaseAll: () => void;
};

export function orderedGate<T>(keys: readonly T[]): OrderedGate<T> {
  const waits = new Map<T, Promise<void>>();
  const releases = new Map<T, () => void>();
  let tail = Promise.resolve();
  for (const key of keys) {
    if (waits.has(key)) continue;
    waits.set(key, tail);
    tail = new Promise<void>((resolve) => releases.set(key, resolve));
  }
  const released = new Set<T>();
  const release = (key: T) => {
    if (released.has(key)) return;
    released.add(key);
    releases.get(key)?.();
  };
  return {
    wait: (key) => waits.get(key) ?? Promise.resolve(),
    release,
    releaseAll: () => {
      for (const key of waits.keys()) release(key);
    },
  };
}
