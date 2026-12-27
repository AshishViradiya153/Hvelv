import "server-only";

/** Viewer-session cookie helpers (NOT auth sessions — see
 *  features/auth/.../cookies/sessionCookie.ts for BA session cookies). */

/** Seconds left on a viewer session, never below zero. */
export function viewerCookieMaxAge(session: {
  expiresAt: string | Date;
}): number {
  return Math.max(
    0,
    Math.floor((new Date(session.expiresAt).getTime() - Date.now()) / 1000),
  );
}
