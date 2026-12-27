import "server-only";

import {
  IMPORT_LIMITS,
  type FolderLimits,
} from "@/features/folders/shared/paths/folderStructure.ts";
import { generateSlug } from "@/lib/utils/text/slug";
import { normalizeFolderPath } from "@/lib/utils/upload/paths";

/** Drag-drop limits exceed import limits but stay bounded so crafted requests cannot
 * drive unbounded work. */
export const BULK_UPLOAD_FOLDER_LIMITS: FolderLimits = {
  maxCount: 1000,
  maxPathLength: IMPORT_LIMITS.maxPathLength,
  maxDepth: 20,
};

/** Case-sensitive: case variants stay distinct paths; the auto-rename flow resolves them downstream. */
export function normalizeFolderPaths(paths: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of paths) {
    if (!raw) continue;
    const normalized = normalizeFolderPath(raw);
    if (!normalized) continue;
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

/** Expand leaves into ancestor prefixes, shallow-first (stable within depth). */
export function expandFolderPrefixes(paths: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of paths) {
    const normalized = normalizeFolderPath(raw);
    if (!normalized) continue;
    let current = "";
    for (const segment of normalized.split("/").filter(Boolean)) {
      current = current ? `${current}/${segment}` : segment;
      if (!seen.has(current)) {
        seen.add(current);
        out.push(current);
      }
    }
  }
  return out.sort((a, b) => a.split("/").length - b.split("/").length);
}

/** Slugified for length accounting only; hierarchy is parentId, never a persisted path. */
function folderPathToSlugPath(normalizedPath: string): string {
  const segments = normalizedPath.split("/").filter(Boolean);
  if (segments.length === 0) return "/";
  return `/${segments.map(generateSlug).join("/")}`;
}

export type BulkPathFailure = { path: string; error: string };

export type BulkFolderPathValidation = {
  validPaths: string[];
  failed: BulkPathFailure[];
};

export function validateBulkFolderPaths(
  paths: string[],
  limits: FolderLimits = BULK_UPLOAD_FOLDER_LIMITS,
): BulkFolderPathValidation {
  // Bound expansion work first: a single huge path must not build O(n^2)
  // retained prefixes before any cap applies.
  const failed: BulkPathFailure[] = [];
  const expirable: string[] = [];
  for (const raw of paths) {
    if (raw.length > limits.maxPathLength) {
      failed.push({
        path: raw,
        error: `Path length exceeds maximum of ${limits.maxPathLength} characters: ${raw.slice(0, limits.maxPathLength)}`,
      });
      continue;
    }
    expirable.push(raw);
  }
  const expanded = expandFolderPrefixes(expirable);
  const overflowPaths = expanded.slice(limits.maxCount);
  const capped = expanded.slice(0, limits.maxCount);

  const validPaths: string[] = [];

  for (const path of overflowPaths) {
    failed.push({
      path,
      error: `Maximum folder count of ${limits.maxCount} exceeded`,
    });
  }

  for (const path of capped) {
    const segments = path.split("/").filter(Boolean);

    if (segments.length > limits.maxDepth) {
      failed.push({
        path,
        error: `Maximum folder depth of ${limits.maxDepth} exceeded`,
      });
      continue;
    }

    let error: string | null = null;
    for (const segment of segments) {
      // Bulk insert trims names downstream; validate the trimmed form so
      // blank/dot segments cannot slip through as empty-named folders.
      const name = segment.trim();
      if (name.length === 0) {
        error = "Folder name cannot be empty";
      } else if (name.length > 255) {
        error = `Folder name exceeds maximum length of 255 characters: ${segment}`;
      } else if (
        /[<>:"/\\|?*\p{Cc}]/u.test(name) ||
        name === "." ||
        name === ".."
      ) {
        error = `Folder name contains invalid characters: ${segment}`;
      }
      if (error) break;
    }

    if (!error) {
      // Real length too: slugify can collapse non-Latin segments to "",
      // which would smuggle arbitrarily long real paths under the cap.
      if (path.length > limits.maxPathLength) {
        error = `Path length exceeds maximum of ${limits.maxPathLength} characters: ${path}`;
      } else {
        const slugPath = folderPathToSlugPath(path);
        if (slugPath.length > limits.maxPathLength) {
          error = `Path length exceeds maximum of ${limits.maxPathLength} characters: ${slugPath}`;
        }
      }
    }

    if (error) failed.push({ path, error });
    else validPaths.push(path);
  }

  return { validPaths, failed };
}
