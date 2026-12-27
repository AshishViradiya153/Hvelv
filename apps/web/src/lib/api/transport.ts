/** URL = surface; header = credential transport (not a secret: gateway still authenticates). */
export const TRANSPORT_HEADER = "x-hvelv-transport";
export const SESSION_TRANSPORT = "session";
export const BEARER_TRANSPORT = "bearer";

export const INTERNAL_API_PREFIX = "/api/internal";

export function isInternalApiPath(pathname: string): boolean {
  return (
    pathname === INTERNAL_API_PREFIX ||
    pathname.startsWith(`${INTERNAL_API_PREFIX}/`)
  );
}
