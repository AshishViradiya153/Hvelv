/** Pure oEmbed target resolution: parse a viewer URL into its link lookup. Never fetches (no SSRF). */
export type OembedTarget =
  | { kind: "app"; identifier: string; origin: string }
  | { kind: "domain"; domain: string; key: string; origin: string };

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function resolveOembedTarget(
  rawUrl: string,
  appOrigin: string,
): OembedTarget | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  const segments = url.pathname.split("/").filter(Boolean);

  // /view/* is served by the app viewer on every host (the proxy excludes
  // it from custom-domain routing), so it resolves by identifier anywhere.
  if (segments[0] === "view" && segments[1]) {
    // Canonical app origin, never the supplied host: /view/{id} resolves
    // by id on any host, so echoing url.origin would let an attacker host
    // inject its own origin into the returned iframe HTML.
    return {
      kind: "app",
      identifier: safeDecode(segments[1]),
      origin: appOrigin,
    };
  }

  if (url.origin === appOrigin) {
    return null;
  }

  // Custom domain: /{key} | /embed/{key} | /{key}/document/{doc}
  if (segments[0] === "embed" && segments[1]) {
    return {
      kind: "domain",
      domain: url.hostname.toLowerCase(),
      key: safeDecode(segments[1]),
      origin: url.origin,
    };
  }
  if (segments[0]) {
    return {
      kind: "domain",
      domain: url.hostname.toLowerCase(),
      key: safeDecode(segments[0]),
      origin: url.origin,
    };
  }
  return null;
}

/** Embed URL for a canonical viewer URL; already-embed canonicals are unchanged. */
export function embedUrlFromCanonical(canonicalUrl: string): string {
  try {
    const url = new URL(canonicalUrl);
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments[0] === "embed" && segments[1]) {
      return canonicalUrl;
    }
    if (segments[0] === "view" && segments[1]) {
      url.pathname = `/view/${segments[1]}/embed`;
      return url.toString();
    }
    if (segments[0]) {
      url.pathname = `/embed/${segments[0]}`;
      return url.toString();
    }
    return canonicalUrl;
  } catch {
    return canonicalUrl;
  }
}

export function clampOembedSize(
  value: string | null,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = value ? Number.parseInt(value, 10) : Number.NaN;
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}
