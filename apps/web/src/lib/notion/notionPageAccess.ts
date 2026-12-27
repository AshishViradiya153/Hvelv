import "server-only";

import type { ExtendedRecordMap } from "notion-types";
import { getBlockValue, parsePageId } from "notion-utils";

import { ApiError } from "@/lib/api/errors";
import { redis } from "@/lib/redis";

import { notion } from "./notionClient";
import { validateNotionUrl } from "./validateNotionUrl";

// The only block types allowed as sub-pages of a linked document.
const PAGE_BLOCK_TYPES = new Set(["page", "collection_view_page"]);

// Sets are derived server-side from the root document's own record map, and a stale cache entry can
// only shrink the set, never expand it, so caching is fail-closed for this security control.
const PAGE_IDS_CACHE_TTL_SEC = 300;

function normalizePageId(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return parsePageId(trimmed) ?? null;
}

/** Root page id comes from server-stored state, never client input, so viewers cannot steer the proxy. */
export async function resolveStoredPageId(storedUri: string): Promise<string> {
  const trimmed = storedUri.trim();
  if (!trimmed) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid Notion URL",
    });
  }

  const direct = parsePageId(trimmed);
  if (direct) return direct;

  // notion.site slug URLs do not embed the id, so resolve the slug first.
  const validation = await validateNotionUrl(trimmed);
  if (!validation.success || !validation.pageId) {
    throw new ApiError({
      code: "bad_request",
      message: validation.error || "Invalid Notion URL",
    });
  }
  return normalizePageId(validation.pageId) ?? validation.pageId;
}

/** Upstream failures (deleted page, private page, outage) surface as a viewer-facing 404, not a 500. */
export async function fetchNotionPage(
  pageId: string,
  options: {
    fetchCollections?: boolean | undefined;
    signFileUrls?: boolean | undefined;
  } = {},
): Promise<ExtendedRecordMap> {
  try {
    return await notion.getPage(pageId, {
      ...(options.fetchCollections === undefined
        ? {}
        : { fetchCollections: options.fetchCollections }),
      ...(options.signFileUrls === undefined
        ? {}
        : { signFileUrls: options.signFileUrls }),
    });
  } catch {
    throw new ApiError({
      code: "not_found",
      message: "This Notion page isn't publicly available or no longer exists.",
    });
  }
}

/** The root record map holds every block, so any navigable page is in the set. */
function collectAllowedPageIds(recordMap: ExtendedRecordMap): Set<string> {
  const allowed = new Set<string>();

  const add = (id: string) => {
    allowed.add(id.toLowerCase());
    const canonical = parsePageId(id);
    if (canonical) allowed.add(canonical.toLowerCase());
  };

  for (const rawId of Object.keys(recordMap.block)) {
    const block = getBlockValue(recordMap.block[rawId]);
    if (block && PAGE_BLOCK_TYPES.has(block.type)) {
      add(rawId);
    }
  }

  return allowed;
}

function allowedPageIdsCacheKey(
  documentId: string,
  rootPageId: string,
): string {
  // rootPageId in the key so a version change (new Notion URI) can never be
  // authorized against a previous version's whitelist.
  return `notion:allowed-page-ids:${documentId}:${rootPageId}`;
}

async function getCachedAllowedPageIds(
  documentId: string,
  rootPageId: string,
): Promise<Set<string> | null> {
  if (!redis) return null;
  try {
    const cached = await redis.get<string[]>(
      allowedPageIdsCacheKey(documentId, rootPageId),
    );
    return cached ? new Set(cached) : null;
  } catch {
    // Cache failures must never break the request; fall back to a live fetch.
    return null;
  }
}

async function setCachedAllowedPageIds(
  documentId: string,
  rootPageId: string,
  allowed: Set<string>,
): Promise<void> {
  if (!redis) return;
  try {
    await redis.set(
      allowedPageIdsCacheKey(documentId, rootPageId),
      Array.from(allowed),
      { ex: PAGE_IDS_CACHE_TTL_SEC },
    );
  } catch {
    // Best-effort: a cache write failure must never break the request.
  }
}

/** Allowed page ids of the document tree: short-lived cache, else a fresh root fetch. */
export async function resolveAllowedPageIds(params: {
  documentId: string;
  rootPageId: string;
}): Promise<Set<string>> {
  const { documentId, rootPageId } = params;

  const cached = await getCachedAllowedPageIds(documentId, rootPageId);
  if (cached) return cached;

  const rootRecordMap = await fetchNotionPage(rootPageId);
  const allowed = collectAllowedPageIds(rootRecordMap);
  await setCachedAllowedPageIds(documentId, rootPageId, allowed);
  return allowed;
}

export async function cacheAllowedPageIds(params: {
  documentId: string;
  rootPageId: string;
  rootRecordMap: ExtendedRecordMap;
}): Promise<void> {
  const { documentId, rootPageId, rootRecordMap } = params;
  await setCachedAllowedPageIds(
    documentId,
    rootPageId,
    collectAllowedPageIds(rootRecordMap),
  );
}

/** Returns the fetchable sub-page id, null for the root, or throws `forbidden`. */
export function authorizeSubPageId(params: {
  rootPageId: string;
  allowedPageIds: Set<string>;
  clientPageId: string | undefined;
}): string | null {
  const { rootPageId, allowedPageIds, clientPageId } = params;

  if (!clientPageId?.trim()) return null;

  const candidate = normalizePageId(clientPageId);
  if (!candidate) {
    throw new ApiError({
      code: "forbidden",
      message: "This page isn't available in this document.",
    });
  }

  const candidateKey = candidate.toLowerCase();
  if (candidateKey === normalizePageId(rootPageId)?.toLowerCase()) {
    return null;
  }

  if (!allowedPageIds.has(candidateKey)) {
    throw new ApiError({
      code: "forbidden",
      message: "This page isn't available in this document.",
    });
  }

  return candidate;
}
