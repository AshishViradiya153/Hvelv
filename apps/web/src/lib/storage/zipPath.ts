/** Windows forbids these characters in a file or folder name. */
const WINDOWS_INVALID_CHARS = /[<>:"|?*]/g;

/** Device names Windows reserves even with an extension ("CON.txt"). */
const WINDOWS_RESERVED_NAME =
  /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

/** C0 controls and DEL: never valid in a member name. */
// eslint-disable-next-line no-control-regex -- intentional: member names must not carry control chars
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;

/** One segment in archive-safe form: the archive filename's filesystem policy
 *  applied per segment; dot/traversal segments become empty. */
function sanitizeZipSegment(raw: string): string {
  // Windows silently strips trailing dots and spaces, so keep the canonical
  // name here or two distinct ZIP members collide on extraction.
  const segment = raw
    .replace(CONTROL_CHARS, "")
    .replace(WINDOWS_INVALID_CHARS, "-")
    .replace(/[. ]+$/g, "");
  if (!segment || segment === "." || segment === "..") return "";
  return WINDOWS_RESERVED_NAME.test(segment) ? `_${segment}` : segment;
}

/** ZIP paths: strip traversal/absolute markers and sanitize every segment
 *  (control and Windows-invalid chars, reserved device names, trailing dots).
 *  The one canonical rule shared by the archive writer and manifest reader. */
export function normalizeZipPath(raw: string): string {
  const safe = raw
    .replace(/\\/g, "/")
    .split("/")
    .map(sanitizeZipSegment)
    .filter((part) => part.length > 0)
    .join("/");

  if (safe.length === 0) {
    throw new Error("Invalid zip path");
  }
  return safe;
}

/** normalizeZipPath for readers that skip an unusable name instead of failing. */
export function normalizeZipPathOrEmpty(raw: string): string {
  try {
    return normalizeZipPath(raw);
  } catch {
    return "";
  }
}

/** Extraction-collision key: case-insensitive filesystems (Windows, default
 *  macOS) and Unicode normalization make distinct ZIP names land on one file. */
export function zipEntryCollisionKey(name: string): string {
  return name.replace(/\/+$/, "").normalize("NFC").toLowerCase();
}

/** Deterministic unique entry name for one archive. `used` holds collision
 *  keys and is updated in place; generated names are reserved too, so a later
 *  genuine "x (2).pdf" cannot collide with a generated one. */
export function uniqueZipEntryName(used: Set<string>, raw: string): string {
  const isDir = raw.endsWith("/");
  const base = isDir ? raw.slice(0, -1) : raw;
  let count = 1;
  let candidate = base;
  while (used.has(zipEntryCollisionKey(candidate))) {
    count += 1;
    const dot = base.lastIndexOf(".");
    const slash = base.lastIndexOf("/");
    candidate =
      dot > slash + 1
        ? `${base.slice(0, dot)} (${count})${base.slice(dot)}`
        : `${base} (${count})`;
  }
  used.add(zipEntryCollisionKey(candidate));
  return isDir ? `${candidate}/` : candidate;
}

export type ZipEntryCandidate = {
  /** Canonical archive path; directories end with "/". */
  path: string;
  /** Stable identity for entries sharing an exact path (a version+document),
   *  so suffix assignment does not depend on input order. */
  stableKey?: string | undefined;
};

/** Final member names for a complete archive, aligned with `entries`. Names
 *  are assigned over the sorted set, so a rebuild cannot re-suffix a file. */
export function planZipEntryNames(
  entries: readonly ZipEntryCandidate[],
): string[] {
  const ordered = entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      if (a.entry.path !== b.entry.path) {
        return a.entry.path < b.entry.path ? -1 : 1;
      }
      const keyA = a.entry.stableKey ?? "";
      const keyB = b.entry.stableKey ?? "";
      if (keyA !== keyB) return keyA < keyB ? -1 : 1;
      return a.index - b.index;
    });
  const used = new Set<string>();
  const names = new Array<string>(entries.length);
  for (const { entry, index } of ordered) {
    names[index] = uniqueZipEntryName(used, entry.path);
  }
  return names;
}
