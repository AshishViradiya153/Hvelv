/** Edge-safe session cookie presence heuristics (no server-only). */

export type CookiePresenceStore = {
  get: (name: string) => { value: string } | undefined;
  getAll?: (() => Array<{ name: string; value: string }>) | undefined;
};

export const SESSION_COOKIE_PREFIXES = ["hvelv", "__Secure-hvelv"] as const;
export const TOKEN_COOKIE = "session_token";

function tokenCookie(prefix: string): string {
  return `${prefix}.${TOKEN_COOKIE}`;
}

export function cookieStoreFromHeader(
  cookieHeader: string | null,
): CookiePresenceStore {
  if (!cookieHeader) {
    return { get: () => undefined, getAll: () => [] };
  }

  const cookies: Array<{ name: string; value: string }> = [];
  for (const part of cookieHeader.split(";")) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    const name = part.slice(0, index).trim();
    let value = part.slice(index + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
      value = value.slice(1, -1);
    }
    if (name) cookies.push({ name, value });
  }

  const byName = new Map(cookies.map((cookie) => [cookie.name, cookie]));
  return {
    get: (name) => byName.get(name),
    getAll: () => cookies,
  };
}

/** Reject empty / obvious garbage so a forged empty cookie ≠ “logged in”. */
function looksLikeToken(value: string | undefined): boolean {
  if (!value) return false;
  const v = value.trim();
  if (v.length < 8) return false;
  if (!/^[\x21-\x7E]+$/.test(v)) return false;
  return true;
}

function isSessionTokenCookieName(name: string): boolean {
  return SESSION_COOKIE_PREFIXES.some(
    (prefix) =>
      name === tokenCookie(prefix) ||
      name.startsWith(`${tokenCookie(prefix)}.`),
  );
}

/** Presence only; crypto validation stays in requireSession/withAuth. */
export function hasSessionCookie(cookieStore: CookiePresenceStore): boolean {
  for (const prefix of SESSION_COOKIE_PREFIXES) {
    const token = cookieStore.get(tokenCookie(prefix))?.value;
    if (looksLikeToken(token)) return true;
    const chunk0 = cookieStore.get(`${tokenCookie(prefix)}.0`)?.value;
    if (looksLikeToken(chunk0)) return true;
  }

  if (typeof cookieStore.getAll === "function") {
    for (const { name, value } of cookieStore.getAll()) {
      if (!isSessionTokenCookieName(name)) continue;
      if (looksLikeToken(value)) return true;
    }
  }

  return false;
}
