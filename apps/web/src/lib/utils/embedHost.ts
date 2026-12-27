/** A host is only usable for a domain lookup if it is unambiguous. */
const HOSTNAME =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/i;

function parseHost(raw: string | null): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (/[,\s/@\\]/.test(value)) return null;
  const host = value.split(":")[0]?.toLowerCase() ?? "";
  return HOSTNAME.test(host) && host.length <= 253 ? host : null;
}

/** Host is the request target; a conflicting forwarding header makes the lookup unsafe. */
export function trustedEmbedHost(headers: Headers): string | null {
  const host = parseHost(headers.get("host"));
  const forwarded = parseHost(headers.get("x-forwarded-host"));
  if (host && forwarded && host !== forwarded) return null;
  return host ?? forwarded;
}

function isLocalEmbedHost(host: string): boolean {
  return (
    host === "localhost" ||
    host.startsWith("localhost.") ||
    host === "127.0.0.1"
  );
}

export function shouldResolveByDomain(
  host: string | null,
  appHost: string | null,
  identifier: string,
): host is string {
  return !!(
    appHost &&
    host &&
    host !== appHost &&
    !isLocalEmbedHost(host) &&
    identifier.length > 0
  );
}
