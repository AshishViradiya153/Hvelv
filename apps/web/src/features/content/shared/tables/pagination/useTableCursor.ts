"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useQueryState } from "nuqs";

import {
  flushNuqsUpdates,
  type NuqsUpdate,
} from "@/features/content/shared/tables/params/tableNuqs.ts";
import { tableCursorParser } from "@/lib/localization/nuqs";

export type TableCursorOptions = {
  cursorKey: string;
  page: number;
  scopeKey?: string | undefined;
};

/** Retained page cursors ceiling (see rememberNextPage). */
const MAX_RETAINED_PAGE_CURSORS = 20;

function trimCursors(cursors: Map<number, string>): void {
  while (cursors.size > MAX_RETAINED_PAGE_CURSORS) {
    const oldest = cursors.keys().next().value;
    if (oldest === undefined) break;
    cursors.delete(oldest);
  }
}

/** A cursor is valid only for the page it was issued for; `fallback` is that page's URL cursor. */
function cursorForPage(
  cursors: ReadonlyMap<number, string>,
  targetPage: number,
  fallback: { page: number; cursor: string } | null,
): string | undefined {
  if (targetPage <= 1) return undefined;
  const known = cursors.get(targetPage);
  if (known) return known;
  if (fallback && fallback.page === targetPage) return fallback.cursor;
  return undefined;
}

/** Numbered paging over a cursor backend; scope changes clear cursors during render. */
export function useTableCursor({
  cursorKey,
  page,
  scopeKey,
}: TableCursorOptions) {
  const [cursorParam, setCursorParam] = useQueryState(
    cursorKey,
    tableCursorParser,
  );
  const pageCursorsRef = useRef<Map<number, string>>(new Map());
  const urlCursorRef = useRef<{ page: number; cursor: string } | null>(
    page > 1 && cursorParam ? { page, cursor: cursorParam } : null,
  );
  const previousScopeRef = useRef(scopeKey);
  useLayoutEffect(() => {
    if (previousScopeRef.current === scopeKey) return;
    previousScopeRef.current = scopeKey;
    pageCursorsRef.current.clear();
    urlCursorRef.current = null;
  }, [scopeKey]);

  useEffect(() => {
    if (page <= 1) {
      pageCursorsRef.current.clear();
      urlCursorRef.current = null;
      if (cursorParam != null) {
        void setCursorParam(null);
      }
      return;
    }

    const cursors = pageCursorsRef.current;
    if (cursorParam) {
      if (cursors.get(page) === cursorParam) {
        urlCursorRef.current = { page, cursor: cursorParam };
        return;
      }
      const foreign = [...cursors.entries()].some(
        ([ownerPage, cursor]) => ownerPage !== page && cursor === cursorParam,
      );
      if (foreign) {
        void setCursorParam(null);
        return;
      }
      urlCursorRef.current = { page, cursor: cursorParam };
      cursors.delete(page);
      cursors.set(page, cursorParam);
      trimCursors(cursors);
      return;
    }

    const known = cursors.get(page);
    if (known) {
      cursors.delete(page);
      cursors.set(page, known);
      void setCursorParam(known);
      return;
    }
    if (urlCursorRef.current?.page === page) {
      urlCursorRef.current = null;
    }
  }, [page, cursorParam, setCursorParam]);

  const clearCursors = useCallback((): NuqsUpdate => {
    pageCursorsRef.current.clear();
    urlCursorRef.current = null;
    return setCursorParam(null);
  }, [setCursorParam]);

  const pageCursor = useCallback((targetPage: number): string | undefined => {
    const cursors = pageCursorsRef.current;
    const cursor = cursorForPage(cursors, targetPage, urlCursorRef.current);
    if (cursor && cursors.get(targetPage) === cursor) {
      cursors.delete(targetPage);
      cursors.set(targetPage, cursor);
    }
    return cursor;
  }, []);

  const rememberNextPage = useCallback(
    (currentPage: number, nextCursor: string | undefined) => {
      if (!nextCursor) return;
      const cursors = pageCursorsRef.current;
      cursors.delete(currentPage + 1);
      cursors.set(currentPage + 1, nextCursor);
      trimCursors(cursors);
    },
    [],
  );

  return {
    cursorForPage: pageCursor,
    rememberNextPage,
    clearCursors,
  };
}

/** True for the server's 400 "Invalid cursor" (possibly wrapped as a cause). */
export function isInvalidCursorError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current != null; depth += 1) {
    if (typeof current === "object") {
      const record = current as {
        message?: unknown;
        cause?: unknown;
      };
      if (
        typeof record.message === "string" &&
        /invalid cursor/i.test(record.message)
      ) {
        return true;
      }
      current = record.cause;
      continue;
    }
    break;
  }
  return false;
}

/** Clear the cursor chain and restart at page 1 when the server rejects a cursor. */
export function useInvalidCursorRecovery(
  error: unknown,
  clearCursors: () => NuqsUpdate,
  setPage: (page: number) => NuqsUpdate,
): void {
  useEffect(() => {
    if (!isInvalidCursorError(error)) return;
    flushNuqsUpdates(clearCursors(), setPage(1));
  }, [error, clearCursors, setPage]);
}

export function resetTablePagination(
  setPage: (page: number) => NuqsUpdate,
  clearCursors: () => NuqsUpdate,
  currentPage: number,
): void {
  const updates: NuqsUpdate[] = [clearCursors()];
  if (currentPage !== 1) {
    updates.push(setPage(1));
  }
  flushNuqsUpdates(...updates);
}
