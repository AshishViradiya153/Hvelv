// Literal process.env.NEXT_PUBLIC_* access is required here: Next.js inlines only static
// references into client bundles, so this helper stays correct when used from client components.
function hostedImageBaseFromEnv(): string | undefined {
  return process.env["NEXT_PUBLIC_R2_IMAGE_PUBLIC_BASE_URL"];
}

function normalizeBaseUrl(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.pathname && parsed.pathname !== "/") return null;
  if (parsed.search || parsed.hash) return null;

  const isLocalHttp =
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
  const isDevLike = process.env.NODE_ENV === "development";
  if (parsed.protocol !== "https:" && !(isLocalHttp && isDevLike)) {
    return null;
  }

  return parsed.origin;
}

/** Lenient: null when unset OR malformed - never throws, so safe in client components. */
function hostedImageBaseUrl(): string | null {
  const raw = hostedImageBaseFromEnv();
  if (!raw?.trim()) return null;
  return normalizeBaseUrl(raw);
}

/** Strict: throws precise errors - for write paths that build new URLs. */
function requireHostedImageBaseUrl(): string {
  const raw = hostedImageBaseFromEnv();
  if (!raw?.trim()) {
    throw new Error(
      "Missing environment variable: NEXT_PUBLIC_R2_IMAGE_PUBLIC_BASE_URL. Set it to the public base URL of the R2 image bucket (custom domain).",
    );
  }
  const normalized = normalizeBaseUrl(raw);
  if (!normalized) {
    throw new Error(
      `Invalid NEXT_PUBLIC_R2_IMAGE_PUBLIC_BASE_URL: "${raw.trim()}". Expected an absolute https origin (or http://localhost in development) without path/query.`,
    );
  }
  return normalized;
}

/** Hosts the `/api/image` proxy may fetch (also servable as stored meta images). */
export const IMAGE_PROXY_HOSTS = [
  "lh3.googleusercontent.com",
  "hvelv.io",
  "www.hvelv.io",
  "app.hvelv.io",
] as const;

export function hostedImageHost(): string | null {
  const base = hostedImageBaseUrl();
  if (!base) return null;
  try {
    return new URL(base).hostname;
  } catch {
    return null;
  }
}

function isR2ImageUrl(value: string): boolean {
  const host = hostedImageHost();
  if (!host) return false;
  try {
    return new URL(value).hostname === host;
  } catch {
    return false;
  }
}

export function isHostedImageUrl(value: string | null | undefined): boolean {
  if (!value?.trim()) return false;
  return isR2ImageUrl(value.trim());
}

export function buildHostedImageUrl(key: string): string {
  const base = requireHostedImageBaseUrl();
  const normalizedKey = key.replace(/^\/+/, "");
  return `${base}/${normalizedKey}`;
}

export function hostedImageKey(url: string): string | null {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(url).pathname);
  } catch {
    return null;
  }

  const key = pathname.replace(/^\/+/, "");
  if (!key || key.endsWith("/")) return null;
  return key;
}

export function orgIdFromHostedImageUrl(url: string): string | null {
  const key = hostedImageKey(url);
  if (!key) return null;
  const [organizationId] = key.split("/");
  return organizationId || null;
}
