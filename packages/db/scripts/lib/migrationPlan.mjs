/** Shared by the migrator so concurrent deploys cannot overlap. */
export const ADVISORY_LOCK_KEY = 727001;

/** Duplicate SQL hashes are a release blocker: dedupe skips the second folder,
 * but fresh-DB checks expect both. @param {Array<{ name: string, hash: string }>} entries @returns {Array<{ hash: string, names: string[] }>} */
export function duplicateMigrationHashes(entries) {
  /** @type {Map<string, string[]>} */
  const byHash = new Map();
  for (const { name, hash } of entries) {
    const names = byHash.get(hash);
    if (names) {
      names.push(name);
    } else {
      byHash.set(hash, [name]);
    }
  }
  return [...byHash]
    .filter(([, names]) => names.length > 1)
    .map(([hash, names]) => ({ hash, names: names.sort() }));
}

/** A known folder whose checksum changed is fatal; already-applied folders are skipped.
 * @param {{ name: string, hash: string, appliedHashByName: Map<string, string>, appliedHashes: Set<string> }} args @returns {"mismatch" | "skip" | "apply"} */
export function decideMigration(args) {
  const { name, hash, appliedHashByName, appliedHashes } = args;
  const appliedHash = appliedHashByName.get(name);
  if (appliedHash !== undefined && appliedHash !== hash) {
    return "mismatch";
  }
  if (appliedHash !== undefined || appliedHashes.has(hash)) {
    return "skip";
  }
  return "apply";
}
