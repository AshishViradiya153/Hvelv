import { normalizeDomain } from "@hvelv/shared/lib/domain";

/** True only when a Vercel payload provably describes the queried slug;
 * missing name/domain fields and wildcards never match an exact slug. */
export function vercelResponseMatchesDomain(
  json: unknown,
  domain: string,
): boolean {
  if (!json || typeof json !== "object") return false;
  const record = json as Record<string, unknown>;
  const name =
    typeof record["name"] === "string"
      ? record["name"]
      : typeof record["domain"] === "string"
        ? record["domain"]
        : undefined;
  if (name === undefined) return false;
  if (name.startsWith("*.")) return false;
  return normalizeDomain(name) === normalizeDomain(domain);
}
