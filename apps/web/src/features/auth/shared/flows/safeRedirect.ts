import { getAppOrigin } from "@/lib/env/envAccessors";

const MAX_INTERNAL_PATH_LENGTH = 512;
const MAX_INVITE_TOKEN_LENGTH = 2048;

export function safeRedirectPath(
  path: string | null | undefined,
): string | null {
  if (!path || typeof path !== "string") return null;

  const trimmed = path.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_INTERNAL_PATH_LENGTH) {
    return null;
  }

  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return null;
  }

  // Reject backslashes/control chars: browsers strip tabs in Location
  // headers, so "/<TAB>/evil.com" would resolve as "//evil.com".
  // eslint-disable-next-line no-control-regex -- detection is the point
  if (/[\\\x00-\x1f\x7f]/.test(trimmed)) return null;

  let decoded: string;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return null;
  }

  if (
    decoded.startsWith("//") ||
    // eslint-disable-next-line no-control-regex -- detection is the point
    /[\\\x00-\x1f\x7f]/.test(decoded) ||
    decoded.includes("..") ||
    /^\s*javascript:/i.test(decoded) ||
    /^\s*data:/i.test(decoded)
  ) {
    return null;
  }

  return trimmed;
}

export function safeReturnToParam(
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  const path = value.startsWith("/") ? value : `/${value}`;
  return safeRedirectPath(path);
}

export function safeInviteFlag(value: string | null | undefined): boolean {
  return value === "1";
}

export function safeInviteToken(
  value: string | string[] | null | undefined,
): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_INVITE_TOKEN_LENGTH) return undefined;
  if (/[\\\0\s]/.test(trimmed)) return undefined;
  return trimmed;
}

export function getTrustedAppOrigin(): string {
  return getAppOrigin();
}

export function getAbsoluteUrl(path: string): string {
  // Absolute URLs pass only when same-origin; a foreign origin is never safe.
  if (path.startsWith("http://") || path.startsWith("https://")) {
    try {
      if (new URL(path).origin === getTrustedAppOrigin()) return path;
    } catch {
      // Fall through to the safe default below.
    }
    return `${getTrustedAppOrigin()}/`;
  }
  const baseURL =
    typeof window !== "undefined" && !process.env["NEXT_PUBLIC_APP_URL"]
      ? window.location.origin
      : getTrustedAppOrigin();
  return `${baseURL}${path.startsWith("/") ? path : `/${path}`}`;
}
