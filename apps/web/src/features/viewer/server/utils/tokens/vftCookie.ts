import "server-only";

import type { NextRequest, NextResponse } from "next/server";

/** Per link, so verifying one link never overwrites another link's token. */
function vftCookieName(linkId: string): string {
  return `hvelv_vft_${linkId}`;
}

const MAX_AGE_SECONDS = 60 * 60 * 23; // 23h - matches mintViewAuthToken

function cookieOptions(maxAge: number, partitioned?: boolean) {
  return partitioned
    ? {
        path: "/",
        maxAge,
        httpOnly: true,
        secure: true,
        sameSite: "none" as const,
        partitioned: true,
      }
    : {
        path: "/",
        maxAge,
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax" as const,
      };
}

export function setVftCookie(
  response: NextResponse,
  linkId: string,
  token: string,
  opts?: { partitioned?: boolean | undefined },
): void {
  const trimmed = token.trim();
  if (!trimmed) return;
  response.cookies.set(
    vftCookieName(linkId),
    trimmed,
    cookieOptions(MAX_AGE_SECONDS, opts?.partitioned),
  );
}

export function readVft(
  request: NextRequest,
  linkId: string,
  bodyToken?: string | null,
): string | undefined {
  const fromBody = bodyToken?.trim();
  if (fromBody) return fromBody;
  const fromCookie = request.cookies.get(vftCookieName(linkId))?.value.trim();
  return fromCookie || undefined;
}
