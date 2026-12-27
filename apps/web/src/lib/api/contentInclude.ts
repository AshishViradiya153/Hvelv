export type ContentHydrateFlags = {
  tags: boolean;
  datarooms: boolean;
  subtreeCounts: boolean;
};

export type ContentInclude = {
  /** Unified nodes mode: single interleaved list. */
  nodes: true;
  hydrate: ContentHydrateFlags;
};

const ALL_HYDRATE: ContentHydrateFlags = {
  tags: true,
  datarooms: true,
  subtreeCounts: true,
};

/** `include` grammar: bare or `nodes` → full hydrate; `nodes,<flags>` → selective
 * hydrate; `folders`/`documents` are gone. */
export function parseContentIncludeParam(
  raw: string | null | undefined,
): { ok: true; include: ContentInclude } | { ok: false; error: string } {
  if (raw == null || raw.trim() === "") {
    return { ok: true, include: { nodes: true, hydrate: { ...ALL_HYDRATE } } };
  }
  const parts = new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  if (parts.has("folders") || parts.has("documents")) {
    return {
      ok: false,
      error:
        "include=folders|documents is no longer supported; use include=nodes",
    };
  }
  const hydrateKeys = ["tags", "datarooms", "counts"] as const;
  const hasHydrateToken = hydrateKeys.some((k) => parts.has(k));
  const known = new Set(["nodes", ...hydrateKeys]);
  for (const p of parts) {
    if (!known.has(p)) {
      return {
        ok: false,
        error: `Unsupported include value "${raw.trim()}"; use include=nodes[,tags|datarooms|counts]`,
      };
    }
  }
  if (!parts.has("nodes") && parts.size > 0 && !hasHydrateToken) {
    return {
      ok: false,
      error: `Unsupported include value "${raw.trim()}"; use include=nodes`,
    };
  }
  const hydrate = hasHydrateToken
    ? {
        tags: parts.has("tags"),
        datarooms: parts.has("datarooms"),
        subtreeCounts: parts.has("counts"),
      }
    : { ...ALL_HYDRATE };
  return { ok: true, include: { nodes: true, hydrate } };
}
