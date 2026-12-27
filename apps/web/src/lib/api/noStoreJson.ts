import "server-only";

import { NextResponse } from "next/server";

/** JSON response that must never be cached by intermediaries/browsers. */
export function noStoreJson(body: unknown, init?: ResponseInit): NextResponse {
  const response = NextResponse.json(body, init);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
