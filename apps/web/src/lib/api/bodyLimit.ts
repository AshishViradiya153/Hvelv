import "server-only";

import {
  declaredExceeds,
  readCappedBytesCore,
} from "@hvelv/shared/lib/responseBytes";

import { ApiError } from "./errors";

/** DoS guard: check declared length before buffering and actual size after, since chunked bodies omit it. */
export const MAX_JSON_BYTES = 1_000_000;

/** Route caps set by the gateways must bind the reader too, not just the header pre-check. */
const declaredCaps = new WeakMap<object, number>();

export function declaredBodyLimit(source: object): number {
  return declaredCaps.get(source) ?? MAX_JSON_BYTES;
}

function tooLarge(message = "Request body too large."): ApiError {
  // 413, not 400: "send a smaller body" and "fix your request" are different
  // instructions for a client.
  return new ApiError({
    code: "payload_too_large",
    message,
  });
}

/** Sub-MB caps must not be reported as a "0 MB limit". */
function formatByteLimit(maxBytes: number): string {
  if (maxBytes < 1024 * 1024) return `${Math.round(maxBytes / 1024)} KB`;
  return `${(maxBytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isMultipart(headers: Headers): boolean {
  return (headers.get("content-type") ?? "")
    .toLowerCase()
    .includes("multipart/form-data");
}

/** Pre-read gate; multipart must declare a length, JSON readers cap while streaming. */
export function assertDeclaredBodySize(
  source: { headers: Headers },
  maxBytes: number,
): void {
  declaredCaps.set(source, maxBytes);
  if (source.headers.get("content-length") === null) {
    if (!isMultipart(source.headers)) return;
    throw new ApiError({
      code: "length_required",
      message: "File uploads must send a Content-Length header.",
    });
  }
  if (declaredExceeds(source.headers, maxBytes)) {
    throw tooLarge(
      `Request body exceeds the ${formatByteLimit(maxBytes)} limit.`,
    );
  }
}

/** Apply the same byte cap to body text that did not arrive as a stream (e.g. a `?data=` fallback). */
export function assertTextSize(
  text: string,
  maxBytes: number = MAX_JSON_BYTES,
): void {
  if (new TextEncoder().encode(text).byteLength > maxBytes) throw tooLarge();
}

/** Streams with a running byte cap; a pre-check alone cannot stop a chunked slow-drip body. */
export async function readCappedBytes(
  source: { body: ReadableStream<Uint8Array> | null; headers: Headers },
  maxBytes: number = declaredBodyLimit(source),
  tooLargeMessage?: string,
): Promise<Uint8Array<ArrayBuffer>> {
  return readCappedBytesCore(source, maxBytes, {
    onTooLarge: () => tooLarge(tooLargeMessage),
  });
}

/** Capped text form of readCappedBytes (UTF-8). */
export async function readCappedText(
  request: Request,
  maxBytes: number = declaredBodyLimit(request),
): Promise<string> {
  const bytes = await readCappedBytes(request, maxBytes);
  return new TextDecoder().decode(bytes);
}
