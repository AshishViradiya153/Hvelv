const MAX_LINK_URL_LENGTH = 2048;
const LINK_SCHEME_RE = /^https?:$/i;

export type LinkUrlValidation =
  | { success: true; url: string; hostname: string }
  | { success: false; error: string };

/** Only http(s) with a real hostname; javascript:, data:, credentials and bare hosts are rejected. */
export function validateLinkUrl(raw: string): LinkUrlValidation {
  const candidate = raw.trim();
  if (!candidate) {
    return { success: false, error: "Link URL is required" };
  }
  if (candidate.length > MAX_LINK_URL_LENGTH) {
    return { success: false, error: "Link URL is too long" };
  }
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { success: false, error: "Enter a valid URL (https://…)" };
  }
  if (!LINK_SCHEME_RE.test(parsed.protocol)) {
    return {
      success: false,
      error: "Only http and https links are supported",
    };
  }
  if (!parsed.hostname.includes(".")) {
    return { success: false, error: "Enter a valid URL (https://…)" };
  }
  if (parsed.username || parsed.password) {
    return {
      success: false,
      error: "Links with embedded credentials are not allowed",
    };
  }
  return { success: true, url: parsed.toString(), hostname: parsed.hostname };
}
