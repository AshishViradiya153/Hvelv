import "server-only";

import { NextResponse } from "next/server";

/** Token-free redirects for one-time credential exchanges. */
export function noStoreRedirect(url: URL, status = 303): NextResponse {
  const response = NextResponse.redirect(url, status);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Robots-Tag", "noindex");
  return response;
}
