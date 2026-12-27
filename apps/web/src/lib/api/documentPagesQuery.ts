import { PAGE_MAX_OFFSET } from "@hvelv/shared/api/pagination";

const PAGES_LIST_MAX_LIMIT = 50;
// Same wall as every other offset list (was a permissive 100k).
const PAGES_LIST_MAX_OFFSET = PAGE_MAX_OFFSET;

export const PAGES_DEFAULT_LIMIT = 10;
export const AGREEMENT_PAGES_LIMIT = 50;

export function offsetLimitFromParams(
  searchParams: URLSearchParams,
  defaultLimit: number,
): { offset: number; limit: number } {
  const rawOffset = Number(searchParams.get("offset") ?? "0") || 0;
  const rawLimit =
    Number(searchParams.get("limit") ?? String(defaultLimit)) || defaultLimit;
  const offset = Math.min(
    PAGES_LIST_MAX_OFFSET,
    Math.max(0, Math.floor(rawOffset)),
  );
  const limit = Math.min(
    PAGES_LIST_MAX_LIMIT,
    Math.max(1, Math.floor(rawLimit)),
  );
  return { offset, limit };
}

export function pageMetaFromParams(searchParams: URLSearchParams): boolean {
  const rawParam = searchParams.get("includePageMetadata");
  if (rawParam === null) return true;
  const raw = rawParam.trim().toLowerCase();
  if (raw === "") return true;
  return !["0", "false", "no"].includes(raw);
}

export type DocumentPagesFieldsMode = "full" | "pagesMeta" | "pagesOnly";

export function docPagesFieldsFromParams(
  searchParams: URLSearchParams,
): DocumentPagesFieldsMode {
  const raw = searchParams.get("fields")?.trim().toLowerCase() ?? "";
  if (raw === "pagesmeta" || raw === "pages_meta") return "pagesMeta";
  if (raw === "pagesonly") return "pagesOnly";
  return "full";
}

/** Page-metadata inclusion by fields mode. Org pages include metadata on
 * `pagesMeta` unconditionally; agreement pages only when asked via query. */
export function includePageMeta(
  fieldsMode: DocumentPagesFieldsMode,
  fromQuery: boolean,
  kind: "org" | "agreement",
): boolean {
  if (fieldsMode === "pagesOnly") return false;
  if (fieldsMode === "pagesMeta") return kind === "org" ? true : fromQuery;
  return fromQuery;
}

export type DocPages = {
  documentId: string;
  documentVersionId: string | null;
  processingStatus: string | null;
  processingError: string | null;
  hasPages: boolean;
  pageCount: number | null;
  pages: Array<{ pageNumber: number; url: string | null; metadata: unknown }>;
  offset: number;
  limit: number;
  hasMore: boolean;
};

export type AgreementPages = {
  documentId: string;
  documentVersionId: string | null;
  hasPages: boolean;
  pageCount: number | null;
  pages: Array<{ pageNumber: number; url: string | null; metadata: unknown }>;
  offset: number;
  limit: number;
  hasMore: boolean;
};

/** Fields every pages payload shares across doc/agreement shapes. */
type ShapeablePages = {
  pageCount: number | null;
  hasPages: boolean;
  hasMore: boolean;
  pages: DocPages["pages"];
};

export function shapePagesResponse(
  mode: DocumentPagesFieldsMode,
  full: ShapeablePages,
): Record<string, unknown> {
  switch (mode) {
    case "full":
      return { ...full };
    case "pagesMeta":
      return {
        pageCount: full.pageCount,
        hasPages: full.hasPages,
        hasMore: full.hasMore,
        pages: full.pages,
      };
    case "pagesOnly":
      return { pages: full.pages };
  }
}
