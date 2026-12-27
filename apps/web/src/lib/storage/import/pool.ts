/** Bounded map; results keep input order; `shouldStop` halts new work. */
export async function mapPool<T, U>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<U>,
  shouldStop?: () => boolean,
): Promise<U[]> {
  let index = 0;
  const results: U[] = new Array<U>(items.length);
  const n = Math.max(1, Math.min(concurrency, items.length || 1));
  const settled = await Promise.allSettled(
    Array.from({ length: n }, async () => {
      while (true) {
        if (shouldStop?.()) return;
        const current = index;
        index += 1;
        if (current >= items.length) return;
        const item = items[current];
        if (item === undefined) return;
        results[current] = await worker(item);
      }
    }),
  );
  // Let in-flight copies settle before reporting a stop: workers must not
  // write after the caller marks the job cancelled.
  const rejection = settled.find(
    (row) =>
      row.status === "rejected" &&
      row.reason instanceof Error &&
      row.reason.name === "CancelledError",
  );
  const failure = rejection ?? settled.find((row) => row.status === "rejected");
  if (failure && failure.status === "rejected") throw failure.reason;
  return results;
}
