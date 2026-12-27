import { CLIENT_CACHE_SCHEMA_VERSION } from "./db";

const ORG_SCOPING_PARAMS = new Set(["slug", "organizationId"]);

export function cacheKeyForUrl(
  url: string,
  tenant: string,
  rolling?: Record<string, string>,
): string {
  const separator = url.indexOf("?");
  const path = separator === -1 ? url : url.slice(0, separator);
  const params = new URLSearchParams(
    separator === -1 ? "" : url.slice(separator + 1),
  );

  const keyParams: string[] = [];
  for (const [name, value] of params.entries()) {
    if (ORG_SCOPING_PARAMS.has(name)) continue;
    const bucket = rolling?.[name];
    keyParams.push(
      `${encodeURIComponent(name)}=${encodeURIComponent(bucket ?? value)}`,
    );
  }

  return [
    `v${CLIENT_CACHE_SCHEMA_VERSION}`,
    encodeURIComponent(tenant),
    encodeURIComponent(path),
    ...keyParams.toSorted(),
  ].join("|");
}
