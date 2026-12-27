import "server-only";

import { auth } from "@/features/auth/server/core/auth";
import {
  cookieStoreFromHeader,
  hasSessionCookie,
} from "@/features/auth/server/session/cookies/sessionCookie";

const SENSITIVE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export async function getSessionByHeaders(
  headers: Headers,
  options?: {
    method?: string | undefined;
    authoritative?: boolean | undefined;
  },
): Promise<Awaited<ReturnType<typeof auth.api.getSession>>> {
  if (!hasSessionCookie(cookieStoreFromHeader(headers.get("cookie")))) {
    return null;
  }

  const method = options?.method?.toUpperCase();
  const isMutating = method ? SENSITIVE_METHODS.has(method) : false;
  const authoritative = options?.authoritative ?? (method ? isMutating : false);
  // The server API returns the session directly (and throws on failure).
  return auth.api.getSession({
    headers,
    query: { disableCookieCache: authoritative },
  });
}
