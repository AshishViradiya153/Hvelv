import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/features/auth/server";

const authHandlers = toNextJsHandler(auth);
type AuthHandler = typeof authHandlers.GET;

// The session token is a credential: only the HttpOnly cookie may leave
// the server. Strip token/session.token from auth JSON responses.
const SESSION_TOKEN_PATHS = [
  "/get-session",
  "/update-session",
  "/sign-in/",
  "/sign-up/",
  "/email-otp/",
  "/passkey/",
  "/two-factor/",
  "/magic-link",
  "/phone-number/",
];

async function withStrippedSessionToken(
  request: Request,
  handler: AuthHandler,
): Promise<Response> {
  const res = await handler(request);
  const { pathname } = new URL(request.url);
  if (!SESSION_TOKEN_PATHS.some((path) => pathname.includes(path))) return res;
  if (!(res.headers.get("content-type") ?? "").includes("application/json")) {
    return res;
  }
  const raw: unknown = await res
    .clone()
    .json()
    .catch(() => null);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return res;
  const body = raw as Record<string, unknown>;
  let changed = false;
  if ("token" in body) {
    delete body["token"];
    changed = true;
  }
  const session = body["session"];
  if (session && typeof session === "object" && "token" in session) {
    delete (session as Record<string, unknown>)["token"];
    changed = true;
  }
  if (!changed) return res;
  const headers = new Headers(res.headers);
  headers.delete("content-length");
  const setCookies =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [];
  if (setCookies.length > 0) {
    headers.delete("set-cookie");
    for (const cookie of setCookies) headers.append("set-cookie", cookie);
  }
  return new Response(JSON.stringify(body), {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

export function GET(request: Request): Promise<Response> {
  return withStrippedSessionToken(request, authHandlers.GET);
}

export function POST(request: Request): Promise<Response> {
  return withStrippedSessionToken(request, authHandlers.POST);
}
