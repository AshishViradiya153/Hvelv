import { toError } from "@/lib/utils/async/toError";

/** Bounded async map; keeps result order. Prefer over unbounded Promise.all. */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  const entries = items.entries();
  const workers = Math.min(Math.max(1, concurrency), items.length);

  await Promise.all(
    Array.from({ length: workers }, () => {
      const worker = (): Promise<void> => {
        const nextEntry = entries.next();
        if (nextEntry.done) return Promise.resolve();
        const [i, item] = nextEntry.value;
        return fn(item, i).then((res) => {
          results[i] = res;
          return worker();
        });
      };

      return worker();
    }),
  );

  return results;
}

export function chunkArray<T>(items: readonly T[], size: number): T[][] {
  if (size <= 0) throw new Error("chunk size must be > 0");
  if (items.length === 0) return [];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

/** Bounded-concurrency `open` in input order; staging is capped so payloads stream. */
export async function mapWindowOrdered<T, R>(
  items: readonly T[],
  concurrency: number,
  open: (item: T, index: number) => Promise<R>,
  apply: (result: R, index: number) => void | Promise<void>,
): Promise<void> {
  if (concurrency <= 0) throw new Error("concurrency must be > 0");
  if (items.length === 0) return;

  const pending = new Map<number, R>();
  let nextToApply = 0;
  // Shared cursors: each worker advances both together, so they never drift.
  const entries = items.entries();
  let opened = 0;
  let failed = false;
  let firstError: unknown;

  // Applies are serialized in input order: an async apply (archiver append,
  // backpressured) must finish before the next index starts, and its
  // rejection must reach the caller instead of becoming unhandled.
  let applyChain: Promise<void> = Promise.resolve();
  const flush = (): Promise<void> => {
    applyChain = applyChain.then(async () => {
      while (!failed && pending.has(nextToApply)) {
        const index = nextToApply;
        const result = pending.get(index) as R;
        pending.delete(index);
        nextToApply++;
        try {
          await apply(result, index);
        } catch (error) {
          firstError ??= error;
          failed = true;
        }
      }
    });
    return applyChain;
  };

  const waiters: Array<() => void> = [];
  const wait = () => new Promise<void>((resolve) => waiters.push(resolve));
  const signal = () => {
    let wake: (() => void) | undefined;
    while ((wake = waiters.shift()) !== undefined) wake();
  };

  const canOpen = () =>
    opened < items.length && opened - nextToApply < concurrency;

  const workers = Math.min(Math.max(1, concurrency), items.length);

  await Promise.all(
    Array.from({ length: workers }, async () => {
      for (;;) {
        if (failed) return;
        if (!canOpen()) {
          if (opened >= items.length) return;
          await wait();
          continue;
        }
        // canOpen() holds, so fewer than items.length entries were consumed: this cannot be
        // done. The check stays because the iterator protocol requires handling it.
        const entry = entries.next();
        if (entry.done) return;
        const [index, item] = entry.value;
        opened += 1;
        try {
          const result = await open(item, index);
          pending.set(index, result);
          await flush();
          signal();
        } catch (error) {
          firstError ??= error;
          failed = true;
          signal();
          return;
        }
      }
    }),
  );

  await flush();
  if (firstError !== undefined) throw toError(firstError);
}
