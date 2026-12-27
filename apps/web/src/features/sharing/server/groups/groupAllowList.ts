import "server-only";

/** The editor submits the full intended list, so saving replaces the stored allow-list:
 * entries removed from the textarea leave the group. */
export function resolveGroupAllowListReplacement(opts: {
  existing: string[];
  emails: string[];
  domains: string[];
}): {
  nextAllowList: string[];
  added: number;
  removed: number;
  skipped: number;
} {
  const existingSet = new Set(opts.existing);
  const next = new Map<string, string>();
  for (const item of [...opts.emails, ...opts.domains]) {
    next.set(item, item);
  }

  let added = 0;
  let skipped = 0;
  for (const item of next.keys()) {
    if (existingSet.has(item)) {
      skipped++;
    } else {
      added++;
    }
  }
  const removed = [...existingSet].filter((item) => !next.has(item)).length;

  return { nextAllowList: Array.from(next.values()), added, removed, skipped };
}
