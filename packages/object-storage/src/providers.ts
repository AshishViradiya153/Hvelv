import {
  isBlockedHostname,
  isBlockedIpLiteral,
  normalizeHostname,
} from "./net-address.js";

export {
  isBlockedHostname,
  isBlockedIpLiteral,
  isLoopbackAddress,
  normalizeHostname,
} from "./net-address.js";

export const STORAGE_PROVIDERS = [
  "aws_s3",
  "cloudflare_r2",
  "digitalocean_spaces",
  "minio",
  "backblaze",
  "wasabi",
  "linode",
  "vultr",
  "scaleway",
  "hetzner",
] as const;

export type StorageProvider = (typeof STORAGE_PROVIDERS)[number];

export function isStorageProvider(value: string): value is StorageProvider {
  return (STORAGE_PROVIDERS as readonly string[]).includes(value);
}

export function needsEndpoint(provider: StorageProvider): boolean {
  return provider !== "aws_s3";
}

export function defaultPathStyle(provider: StorageProvider): boolean {
  return provider === "minio";
}

const DEFAULT_REGIONS: Record<StorageProvider, string> = {
  aws_s3: "us-east-1",
  cloudflare_r2: "auto",
  digitalocean_spaces: "us-east-1",
  minio: "us-east-1",
  backblaze: "us-east-1",
  wasabi: "us-east-1",
  linode: "us-east-1",
  vultr: "us-east-1",
  scaleway: "fr-par",
  hetzner: "eu-central-1",
};

export function defaultRegion(provider: StorageProvider): string {
  return DEFAULT_REGIONS[provider];
}

export function parseEndpoint(url: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Invalid object storage endpoint URL");
  }

  if (parsed.pathname !== "/" && parsed.pathname !== "") {
    throw new Error("Object storage endpoint must not include a path");
  }

  if (parsed.username || parsed.password) {
    throw new Error("Object storage endpoint must not include credentials");
  }
  if (parsed.search || parsed.hash) {
    throw new Error("Object storage endpoint must not include query/hash");
  }
  return parsed;
}

export function assertHttpsEndpoint(url: string): void {
  const parsed = parseEndpoint(url);

  if (parsed.protocol === "https:") return;

  if (
    parsed.protocol === "http:" &&
    process.env["NODE_ENV"] === "development"
  ) {
    return;
  }

  throw new Error("Object storage endpoint must use https");
}

/** MinIO on loopback in development: exempt from https/SSRF deny-lists. */
export function isLocalhostDevEndpoint(
  provider: StorageProvider,
  endpoint: string,
): boolean {
  try {
    const host = normalizeHostname(parseEndpoint(endpoint).hostname);
    return (
      provider === "minio" &&
      ["localhost", "127.0.0.1", "::1"].includes(host) &&
      process.env["NODE_ENV"] === "development"
    );
  } catch {
    return false;
  }
}

export function assertProviderEndpoint(args: {
  provider: StorageProvider;
  endpoint: string;
  allowPrivate?: boolean;
}): void {
  const parsed = parseEndpoint(args.endpoint);
  const host = normalizeHostname(parsed.hostname);

  // Dev loopback MinIO stays exempt (see isLocalhostDevEndpoint).
  if (isLocalhostDevEndpoint(args.provider, args.endpoint)) {
    return;
  }

  if (args.provider === "minio") {
    if (parsed.protocol !== "https:") {
      throw new Error(
        "MinIO endpoint must use https (http allowed only for localhost)",
      );
    }
  } else if (parsed.protocol !== "https:") {
    throw new Error("Object storage endpoint must use https");
  }

  if (isBlockedHostname(host)) {
    throw new Error(
      "Object storage endpoint must not use a local/internal hostname",
    );
  }

  if (isBlockedIpLiteral(host, { allowPrivate: args.allowPrivate })) {
    throw new Error(
      "Object storage endpoint must not target a private or reserved IP",
    );
  }

  if (args.provider === "minio") {
    return;
  }

  if (args.provider === "aws_s3") {
    if (!isAwsS3Host(host)) {
      throw new Error(
        "Amazon S3 endpoint must be an s3.amazonaws.com endpoint",
      );
    }
    return;
  }
}

function isAwsS3Host(host: string): boolean {
  return (
    /^s3\.amazonaws\.com$/.test(host) ||
    /^s3\.[a-z0-9-]+\.amazonaws\.com$/.test(host) ||
    /^s3\.dualstack\.[a-z0-9-]+\.amazonaws\.com$/.test(host) ||
    /^[a-z0-9][a-z0-9.-]*\.s3\.[a-z0-9-]+\.amazonaws\.com$/.test(host) ||
    /^[a-z0-9][a-z0-9.-]*\.s3\.dualstack\.[a-z0-9-]+\.amazonaws\.com$/.test(
      host,
    )
  );
}
