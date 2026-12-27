import { isValidDomain as isValidDomainShared } from "@hvelv/shared/lib/registrableDomain";

/** Falls back to the raw key when it is not valid percent-encoding. */
export function decodeKey(key: string): string {
  try {
    return key ? decodeURIComponent(key) : "";
  } catch {
    return key || "";
  }
}

export const isRegistrableDomain = (domain: string): boolean =>
  isValidDomainShared(domain);

/** Open-redirect guard: http(s) only; external hosts need allowlisting when `allowExternal` is false. */
function isValidRedirectUrl(
  url: string | null | undefined,
  options?: {
    allowExternal?: boolean | undefined;
    allowedOrigins?: string[] | undefined;
    currentOrigin?: string | undefined;
  },
): boolean {
  if (!url || url.trim() === "") {
    return false;
  }

  try {
    const urlObj = new URL(url);

    const dangerousProtocols = [
      "javascript:",
      "data:",
      "file:",
      "vbscript:",
      "about:",
      "chrome:",
      "chrome-extension:",
    ];
    const protocol = urlObj.protocol.toLowerCase();
    if (
      dangerousProtocols.some((dangerousProtocol) =>
        protocol.startsWith(dangerousProtocol),
      )
    ) {
      return false;
    }

    if (protocol !== "http:" && protocol !== "https:") {
      return false;
    }

    const urlOrigin = urlObj.origin.toLowerCase();

    if (options?.allowExternal === false) {
      const current = options.currentOrigin?.toLowerCase();
      if (!current) return false;
      return urlOrigin === current;
    }

    if (options?.allowedOrigins && options.allowedOrigins.length > 0) {
      const isAllowed = options.allowedOrigins.some((allowedOrigin) => {
        try {
          return new URL(allowedOrigin).origin.toLowerCase() === urlOrigin;
        } catch {
          return allowedOrigin.toLowerCase() === urlOrigin;
        }
      });
      if (!isAllowed) {
        return false;
      }
    }

    return true;
  } catch {
    return false;
  }
}

export function validateRedirectUrl(
  url: string | null | undefined,
  options?: {
    allowExternal?: boolean | undefined;
    allowedOrigins?: string[] | undefined;
    currentOrigin?: string | undefined;
  },
): string | null {
  if (!isValidRedirectUrl(url, options)) {
    return null;
  }
  return url || null;
}
