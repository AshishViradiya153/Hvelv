import "server-only";

import type { NextRequest } from "next/server";
import { safeDestr } from "destr";

import { ApiError } from "@/lib/api/errors";
import {
  isJsonObject,
  type JsonObject,
  type JsonValue,
} from "@/lib/types/jsonValue";

import { assertTextSize, declaredBodyLimit, readCappedText } from "./bodyLimit";

function badBody(message = "Invalid request body format"): ApiError {
  return new ApiError({ code: "bad_request", message });
}

/** One strict parse for every branch: `safeDestr` rejects `__proto__` payloads. */
function asObject(text: string): JsonObject {
  let value: JsonValue;
  try {
    value = safeDestr<JsonValue>(text);
  } catch {
    throw badBody();
  }
  if (!isJsonObject(value)) throw badBody();
  return value;
}

/** JSON is UTF-8 (RFC 8259); a wrong charset is a 415, not a misleading 400. */
function assertUtf8(contentType: string): void {
  const charset = /charset\s*=\s*"?([^;\s"]+)/i.exec(contentType)?.[1];
  if (charset && !/^utf-?8$/i.test(charset)) {
    throw new ApiError({
      code: "unsupported_media_type",
      status: 415,
      message: "Only UTF-8 encoded request bodies are supported.",
    });
  }
}

export async function readJsonObjectBody(
  request: NextRequest,
): Promise<JsonObject> {
  const contentType = request.headers.get("content-type") ?? "";
  assertUtf8(contentType);

  // Never `request.json()`: it buffers unboundedly and a chunked body can omit
  // content-length. readCappedText streams with a running cap (including any
  // route-specific cap declared by the auth gateway).
  const text = await readCappedText(request);

  const isTextFallback =
    contentType.includes("text/plain") ||
    contentType.includes("application/octet-stream");

  try {
    return asObject(text);
  } catch (error) {
    if (!isTextFallback || !(error instanceof ApiError)) throw error;
    // Beacon clients that cannot send JSON put the payload in ?data=.
    const dataParam = new URL(request.url).searchParams.get("data");
    if (!dataParam) throw error;
    assertTextSize(dataParam, declaredBodyLimit(request));
    return asObject(dataParam);
  }
}
