/** Pure filename helpers (no server-only deps — import-safe everywhere). */

/** Lowercased extension without the dot, or null. */
export function extensionOf(name: string): string | null {
  const index = name.lastIndexOf(".");
  if (index <= 0 || index === name.length - 1) return null;
  return name.slice(index + 1).toLowerCase();
}

export function splitFilename(filename: string): {
  name: string;
  ext: string;
} {
  const parts = filename.split(".");
  if (parts.length > 1) {
    const name = parts.slice(0, -1).join(".");
    const ext = `.${parts[parts.length - 1]}`;
    return { name, ext };
  }
  return { name: filename, ext: "" };
}
