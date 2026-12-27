import type { NextRequest, NextResponse } from "next/server";

import { ApiError } from "@/lib/api/errors";

import { readCappedText } from "./bodyLimit";

export async function readJsonBody(
  request: NextRequest,
): Promise<Record<string, unknown>> {
  let text: string;
  try {
    text = await readCappedText(request);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError({
      code: "bad_request",
      message: "Failed to read request body",
    });
  }
  if (!text.trim()) return {};
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid JSON in request body",
    });
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new ApiError({
      code: "bad_request",
      message: "Request body must be a JSON object",
    });
  }
  return value as Record<string, unknown>;
}

/** A client id is echoed into headers, logs and bodies, so only a plain token is kept. */
const CLIENT_REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/;

/** Request id for logs: caller token, else platform id, else new. */
export function requestId(headers: Headers): string {
  const own = headers.get("x-request-id")?.trim();
  if (own && CLIENT_REQUEST_ID.test(own)) return own;
  return headers.get("x-vercel-id") ?? crypto.randomUUID();
}

export function privateResponse(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
