import "server-only";

import { cookies } from "next/headers";

import { isProduction } from "@/lib/env/envAccessors";

import { SESSION_COOKIE_PREFIXES, TOKEN_COOKIE } from "./sessionCookie";

const SESSION_COOKIE_NAMES = [
  TOKEN_COOKIE,
  "session_data",
  "account_data",
  "dont_remember",
] as const;

function isSessionAuthCookieName(name: string): boolean {
  return SESSION_COOKIE_PREFIXES.some((prefix) =>
    SESSION_COOKIE_NAMES.some((cookieName) => {
      const base = `${prefix}.${cookieName}`;
      return name === base || name.startsWith(`${base}.`);
    }),
  );
}

export async function clearSessionAuthCookies(): Promise<void> {
  const store = await cookies();
  for (const { name } of store.getAll()) {
    if (!isSessionAuthCookieName(name)) continue;
    // `delete` omits Secure, and browsers ignore a __Secure- cookie without
    // it: set the expired cookie with the attributes it was written with.
    store.set(name, "", {
      expires: new Date(0),
      path: "/",
      httpOnly: true,
      secure: isProduction(),
      sameSite: "lax",
    });
  }
}
