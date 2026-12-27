"use client";

import { useEffect, useMemo, useRef } from "react";

import { pageAssetUrl } from "@/features/viewer/shared/view/analytics/pageOneUrl.ts";
import { MAX_PAGES_LIMIT } from "@/lib/constants/content";

import {
  DEFAULT_PREFETCH_RADIUS,
  PREFETCH_CONCURRENCY,
  selectPrefetchPhases,
  type PrefetchPageEntry,
} from "./prefetchWindow";
import { preloadImageWithRemint } from "./preloadImageWithRemint";

type PageImageEntry = PrefetchPageEntry;

/** Warmed page URLs kept per viewer; a document has at most MAX_PAGES_LIMIT pages. */
const MAX_WARMED_PAGE_IMAGES = MAX_PAGES_LIMIT;

export function usePreloadPageImages(
  entries: PageImageEntry[],
  centerPage: number,
  options?: {
    concurrency?: number | undefined;
    enabled?: boolean | undefined;
    radius?: number | undefined;
    linkId?: string | null | undefined;
  },
): void {
  const concurrency = options?.concurrency ?? PREFETCH_CONCURRENCY;
  const enabled = options?.enabled ?? true;
  const radius = options?.radius ?? DEFAULT_PREFETCH_RADIUS;
  const linkId = options?.linkId ?? null;
  const warmedRef = useRef(new Set<string>());

  const phases = useMemo(
    () => selectPrefetchPhases(entries, centerPage, radius),
    [entries, centerPage, radius],
  );

  useEffect(() => {
    if (!enabled) return;
    if (phases.priority.length === 0 && phases.rest.length === 0) return;

    const controller = new AbortController();
    const warmed = warmedRef.current;

    const load = (entry: PrefetchPageEntry) => {
      if (warmed.has(entry.url)) {
        return Promise.resolve<"ok" | "error" | "aborted">("ok");
      }
      warmed.add(entry.url);
      while (warmed.size > MAX_WARMED_PAGE_IMAGES) {
        const oldest = warmed.values().next().value;
        if (oldest === undefined) break;
        warmed.delete(oldest);
      }
      return preloadImageWithRemint(entry.url, {
        linkId,
        signal: controller.signal,
      }).then((result) => {
        if (result !== "ok") warmed.delete(entry.url);
        return result;
      });
    };

    const pump = (queue: PrefetchPageEntry[]) =>
      new Promise<void>((resolve) => {
        let cursor = 0;
        let active = 0;
        const tick = () => {
          while (
            !controller.signal.aborted &&
            active < concurrency &&
            cursor < queue.length
          ) {
            const entry = queue[cursor];
            cursor += 1;
            if (!entry) break;
            active += 1;
            void load(entry).finally(() => {
              active -= 1;
              if (controller.signal.aborted) {
                resolve();
                return;
              }
              if (cursor >= queue.length && active === 0) {
                resolve();
                return;
              }
              tick();
            });
          }
          if (queue.length === 0 || (cursor >= queue.length && active === 0)) {
            resolve();
          }
        };
        tick();
      });

    void (async () => {
      for (const entry of phases.priority) {
        if (controller.signal.aborted) return;
        await load(entry);
      }
      if (controller.signal.aborted) return;
      await pump(phases.rest);
    })();

    return () => {
      controller.abort();
    };
  }, [phases, concurrency, enabled, linkId]);
}

export function toPageImageEntries(
  pages: Array<{
    pageNumber: number;
    file?: string | undefined;
    url?: string | undefined;
  }>,
): PageImageEntry[] {
  const out: PageImageEntry[] = [];
  for (const page of pages) {
    const url = pageAssetUrl(page);
    if (!url) continue;
    out.push({ pageNumber: page.pageNumber, url });
  }
  return out;
}
