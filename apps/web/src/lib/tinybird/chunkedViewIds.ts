import { chunkArray, mapWithConcurrency } from "@/lib/async/mapWithConcurrency";

/** How many view ids one pipe call carries. */
const CHUNK_SIZE = 400;

export const CHUNK_CONCURRENCY = 8;

export function chunkViewIds(viewIds: readonly string[]): string[][] {
  return chunkArray(viewIds, CHUNK_SIZE);
}

async function mapViewIdChunks<T>(
  viewIds: readonly string[],
  fn: (viewIds: string[], chunkIndex: number) => Promise<T>,
  concurrency = CHUNK_CONCURRENCY,
): Promise<T[]> {
  const chunks = chunkViewIds(viewIds);
  if (chunks.length === 0) return [];
  return mapWithConcurrency(chunks, concurrency, (chunk, i) => fn(chunk, i));
}

/** Keep the list an array from DB read to pipe call; an empty list means no rows for view-keyed pipes. */
export async function flatMapViewIdChunks<T>(
  viewIds: readonly string[],
  fn: (viewIds: string[]) => Promise<readonly T[]>,
  concurrency = CHUNK_CONCURRENCY,
): Promise<T[]> {
  const parts = await mapViewIdChunks(viewIds, fn, concurrency);
  return parts.flat();
}

/** Scope contract: null/undefined = unscoped; explicit [] = scoped to nothing, zero rows, pipe untouched. */
export async function fetchByViewIds<T>(
  viewIds: readonly string[] | null | undefined,
  fetch: (viewIds: string[]) => Promise<{ data: T[] }>,
): Promise<T[]> {
  if (viewIds == null) {
    return (await fetch([])).data;
  }
  const ids = viewIds.filter((id) => id.length > 0);
  if (ids.length === 0) {
    return [];
  }
  if (ids.length <= CHUNK_SIZE) {
    return (await fetch(ids)).data;
  }
  return flatMapViewIdChunks(ids, async (chunk) => {
    return (await fetch(chunk)).data;
  });
}
