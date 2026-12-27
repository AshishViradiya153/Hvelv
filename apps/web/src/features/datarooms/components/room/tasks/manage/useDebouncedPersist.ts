import { useCallback, useRef } from "react";
import { useDebouncedCallback } from "use-debounce";

const TASK_AUTOSAVE_DEBOUNCE_MS = 500;

/** Debounced autosave: `flushPending` saves now (on close),
 *  `cancelPending` discards it (explicit save or reset). */
export function useDebouncedPersist<Args extends unknown[]>(
  onPersist: (...args: Args) => void | Promise<void>,
  delayMs: number = TASK_AUTOSAVE_DEBOUNCE_MS,
) {
  const generationRef = useRef(0);

  const debouncedOnPersist = useDebouncedCallback(
    (generation: number, ...args: Args) => {
      if (generation !== generationRef.current) return;
      void onPersist(...args);
    },
    delayMs,
  );

  const schedule = useCallback(
    (...args: Args) => {
      debouncedOnPersist(generationRef.current, ...args);
    },
    [debouncedOnPersist],
  );

  const flushPending = useCallback(() => {
    debouncedOnPersist.flush();
  }, [debouncedOnPersist]);

  const cancelPending = useCallback(() => {
    generationRef.current += 1;
    debouncedOnPersist.cancel();
  }, [debouncedOnPersist]);

  return { schedule, flushPending, cancelPending };
}
