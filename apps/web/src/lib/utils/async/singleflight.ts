import { toError } from "./toError";

const flights = new Map<string, Promise<unknown>>();

const FLIGHT_TIMEOUT_MS = 30_000;

export function singleflight<T>(
  key: string,
  load: () => Promise<T>,
): Promise<T> {
  const existing = flights.get(key);
  if (existing) return existing as Promise<T>;

  let loadPromise: Promise<T>;
  try {
    loadPromise = load();
  } catch (error) {
    return Promise.reject(toError(error));
  }

  // A sync throw has no race to observe the timeout rejection — start none.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("singleflight timed out")),
      FLIGHT_TIMEOUT_MS,
    );
    timer.unref();
  });

  const promise = Promise.race([loadPromise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });

  // Joiners share the raced promise (timeout guards them too); evict only
  // when the LOAD settles so a timeout cannot spawn a duplicate load.
  const evict = () => {
    if (flights.get(key) === promise) flights.delete(key);
  };
  loadPromise.then(evict, evict);

  flights.set(key, promise);
  return promise;
}
