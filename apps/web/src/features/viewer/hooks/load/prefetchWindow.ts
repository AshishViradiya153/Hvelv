export type PrefetchPageEntry = {
  pageNumber: number;
  url: string;
};

export const DEFAULT_PREFETCH_RADIUS = 3;

export const PREFETCH_CONCURRENCY = 3;

function selectPrefetchWindow(
  entries: PrefetchPageEntry[],
  centerPage: number,
  radius: number = DEFAULT_PREFETCH_RADIUS,
): PrefetchPageEntry[] {
  if (entries.length === 0 || radius < 0) return [];

  const unique = new Map<string, number>();
  for (const entry of entries) {
    const url = entry.url.trim();
    if (!url) continue;
    if (Math.abs(entry.pageNumber - centerPage) > radius) continue;
    if (!unique.has(url)) unique.set(url, entry.pageNumber);
  }

  return [...unique.entries()]
    .sort(
      (a, b) =>
        Math.abs(a[1] - centerPage) - Math.abs(b[1] - centerPage) ||
        a[1] - b[1],
    )
    .map(([url, pageNumber]) => ({ url, pageNumber }));
}

export function selectPrefetchPhases(
  entries: PrefetchPageEntry[],
  centerPage: number,
  radius: number = DEFAULT_PREFETCH_RADIUS,
): { priority: PrefetchPageEntry[]; rest: PrefetchPageEntry[] } {
  const window = selectPrefetchWindow(entries, centerPage, radius);
  const priority: PrefetchPageEntry[] = [];
  const rest: PrefetchPageEntry[] = [];
  for (const entry of window) {
    if (entry.pageNumber === centerPage && priority.length === 0) {
      priority.push(entry);
    } else {
      rest.push(entry);
    }
  }
  return { priority, rest };
}
