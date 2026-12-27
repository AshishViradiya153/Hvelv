import { isOrgAppSection } from "@/features/organization/shell/orgAppSections";
import { isValidContentFilter, type ContentFilter } from "@/lib/constants";
import {
  getDataroomDocDetailUrl,
  roomFolderUrl,
} from "@/lib/utils/routes/dataroomRoutes";
import {
  getOrganizationFolderUrl,
  getPersonalFolderUrl,
} from "@/lib/utils/routes/orgDocumentsRoutes";

import type { TabTarget } from "./types";

/** Malformed percent-encoding in a crafted URL must not crash route sync. */
function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function tabHref(slug: string, target: TabTarget): string {
  switch (target.kind) {
    case "document": {
      if (target.dataroomId) {
        return getDataroomDocDetailUrl(
          slug,
          target.dataroomId,
          target.documentId,
        );
      }
      return `/organization/${slug}/${encodeURIComponent(target.documentId)}`;
    }
    case "org-folder":
      return getOrganizationFolderUrl(
        slug,
        target.contentFilter,
        target.folderId,
      );
    case "personal-folder":
      return getPersonalFolderUrl(slug, target.folderId);
    case "dataroom-folder":
      return roomFolderUrl(slug, target.dataroomId, target.folderId);
    case "link":
      return `/organization/${slug}/links/${encodeURIComponent(target.linkId)}`;
  }
}

/** Stable cache/dedupe key independent of slug and href, so scopes share one resolution. */
export function targetKey(target: TabTarget): string {
  switch (target.kind) {
    case "document":
      return `document:${target.documentId}`;
    case "org-folder":
    case "personal-folder":
    case "dataroom-folder":
      return `folder:${target.folderId}`;
    case "link":
      return `link:${target.linkId}`;
  }
}

const FOLDER_SEGMENT = /\/folders\/([^/]+)\/?$/;
const LINK_DETAIL = /^\/organization\/([^/]+)\/links\/([^/]+)\/?$/;

function segments(pathname: string): string[] {
  return pathname.split("/").filter(Boolean);
}

export function orgSlugFromPathname(pathname: string): string | null {
  const parts = segments(pathname);
  if (parts[0] !== "organization") return null;
  return parts[1] ?? null;
}

/** Folder tabs need an explicitly open, live folder; roots/sections/trash are navigation, not tabs. */
function parseFolderTarget(pathname: string): {
  slug: string;
  target: TabTarget;
} | null {
  const parts = segments(pathname);
  const slug = parts[1];
  if (!slug) return null;

  const folderId = pathname.match(FOLDER_SEGMENT)?.[1];
  if (!folderId) return null;

  if (parts[2] === "datarooms") {
    const dataroomId = parts[3];
    if (!dataroomId) return null;
    // Only `.../datarooms/[id]/folders/[nodeId]` is a folder tab. Every other
    // room sub-page (analytics, settings, tasks, trash) renders its own chrome.
    if (parts[4] !== "folders") return null;
    return {
      slug,
      target: {
        kind: "dataroom-folder",
        folderId: safeDecode(folderId),
        dataroomId,
      },
    };
  }

  if (parts[2] === "deleted") return null;

  if (parts[2] === "personal") {
    if (parts[3] !== "folders") return null;
    return {
      slug,
      target: {
        kind: "personal-folder",
        folderId: safeDecode(folderId),
      },
    };
  }

  const contentFilter = readContentFilter(parts[2]);
  if (!contentFilter) return null;
  return {
    slug,
    target: {
      kind: "org-folder",
      folderId: safeDecode(folderId),
      contentFilter,
    },
  };
}

function readContentFilter(segment: string | undefined): ContentFilter | null {
  if (segment === undefined || segment === "folders") return "organization";
  if (isValidContentFilter(segment)) return segment;
  return null;
}

/** Returns null for anything that is not a tab - the tab bar's single
 * activation check. */
export function parseTabTarget(
  pathname: string,
  search: string,
): { slug: string; target: TabTarget } | null {
  const parts = segments(pathname);
  if (parts[0] !== "organization") return null;
  const slug = parts[1];
  if (!slug) return null;

  const linkMatch = pathname.match(LINK_DETAIL);
  if (linkMatch) {
    const linkId = safeDecode(linkMatch[2] ?? "");
    return linkId ? { slug, target: { kind: "link", linkId } } : null;
  }

  if (
    parts[2] === "datarooms" &&
    parts[4] === "documents" &&
    parts[3] &&
    parts[5]
  ) {
    return {
      slug,
      target: {
        kind: "document",
        documentId: safeDecode(parts[5]),
        dataroomId: safeDecode(parts[3]),
      },
    };
  }

  const folder = parseFolderTarget(pathname);
  if (folder) return folder;

  // Document detail: /organization/[slug]/[documentId]. Structural segments
  // (folders, tree) and app sections / filters were all rejected above.
  const second = parts[2];
  if (
    !second ||
    second === "folders" ||
    second === "tree" ||
    second === "deleted" ||
    isOrgAppSection(second) ||
    isValidContentFilter(second)
  ) {
    return null;
  }

  const dataroomId =
    new URLSearchParams(search).get("dataroomId")?.trim() || undefined;
  return {
    slug,
    target: {
      kind: "document",
      documentId: safeDecode(second),
      ...(dataroomId ? { dataroomId } : {}),
    },
  };
}
