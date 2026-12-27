import "server-only";

import { NextResponse } from "next/server";
import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

import { ApiError } from "@/lib/api/errors";
import { buildContentDisposition } from "@/lib/storage/contentDisposition";
import { ifNoneMatchSatisfied, quotedEtag } from "@/lib/storage/httpEtag";
import { InvalidRangeError, parseRangeHeader } from "@/lib/storage/httpRange";
import { getOrgS3, type S3Options } from "@/lib/storage/s3Client";
import { toApiErrorFromS3 } from "@/lib/storage/s3Errors";
import { assertOrgObjectKey } from "@/lib/storage/s3Key";
import { isScriptableContent } from "@/lib/utils/file/scriptableContent";

/** Stream CSP: sandbox all inline; scriptable types force attachment. */
const STREAM_CSP = [
  "default-src 'none'",
  "sandbox",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

function destroyBody(body: unknown): void {
  const candidate = body as {
    destroy?: (() => void) | undefined;
    cancel?: (() => Promise<void>) | undefined;
  } | null;
  if (typeof candidate?.destroy === "function") {
    candidate.destroy();
  } else if (typeof candidate?.cancel === "function") {
    void candidate.cancel().catch(() => undefined);
  }
}

function toWebStream(body: unknown): ReadableStream<Uint8Array> {
  if (
    body &&
    typeof body === "object" &&
    "transformToWebStream" in body &&
    typeof (body as { transformToWebStream: () => ReadableStream<Uint8Array> })
      .transformToWebStream === "function"
  ) {
    return (
      body as { transformToWebStream: () => ReadableStream<Uint8Array> }
    ).transformToWebStream();
  }

  throw new ApiError({
    code: "internal_server_error",
    message: "Failed to stream file",
  });
}

function isS3RangeError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  return (
    ("name" in error && error.name === "InvalidRange") ||
    ("Code" in error && error.Code === "InvalidRange")
  );
}

export type StreamS3Options = {
  organizationId: string;
  key: string;
  s3Options: S3Options;
  range: string | null;
  mime: string;
  disposition: "inline" | "attachment";
  fileName: string;
  /** Default private, no-store. Page/image streams pass asset-token TTL. */
  cacheControl?: string | undefined;
  /** Client validator from `If-None-Match`; enables the bodiless 304 path. */
  ifNoneMatch?: string | null | undefined;
  /** Client `If-Range` validator; a mismatch drops Range and serves 200. */
  ifRange?: string | null | undefined;
};

function toS3Range(range: string | null): string | undefined {
  try {
    return parseRangeHeader(range);
  } catch (error) {
    if (error instanceof InvalidRangeError) {
      throw new ApiError({
        code: "bad_request",
        message: error.message,
      });
    }

    throw error;
  }
}

function resolveStreamDisposition(
  requestedDisposition: "inline" | "attachment",
  contentType: string | null | undefined,
  fileName: string | null | undefined,
): "inline" | "attachment" {
  if (
    requestedDisposition === "inline" &&
    isScriptableContent({ mime: contentType, fileName })
  ) {
    return "attachment";
  }
  return requestedDisposition;
}

/** A 304 has no body, so never send one to a client that asked for a byte
 *  window. Callers authorize first, so a 304 still re-checks the credential. */
function shouldReturnNotModified(input: {
  etag: string | null;
  range: string | undefined;
  ifNoneMatch: string | null | undefined;
}): boolean {
  if (!input.etag || input.range) return false;
  return ifNoneMatchSatisfied(input.ifNoneMatch, input.etag);
}

function notModified(etag: string, cacheControl: string): NextResponse {
  return new NextResponse(null, {
    status: 304,
    headers: {
      ETag: etag,
      "Cache-Control": cacheControl,
      // Must match the stored 200/206 or a cache may serve a partial.
      Vary: "Range",
    },
  });
}

/** Null when the object cannot be probed, so the caller falls back to a GET. */
async function probeEtag(
  client: unknown,
  config: { bucket: string },
  key: string,
): Promise<string | null> {
  try {
    const head = await (
      client as {
        send: (
          command: HeadObjectCommand,
        ) => Promise<{ ETag?: string | undefined }>;
      }
    ).send(new HeadObjectCommand({ Bucket: config.bucket, Key: key }));
    return quotedEtag(head.ETag);
  } catch {
    return null;
  }
}

export async function streamS3(opts: StreamS3Options): Promise<NextResponse> {
  const range = toS3Range(opts.range);
  const cacheControl = opts.cacheControl ?? "private, no-store";

  try {
    assertOrgObjectKey(opts.organizationId, opts.key);
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Invalid file path";
    throw new ApiError({
      code: msg.includes("belong") ? "forbidden" : "bad_request",
      message: msg.includes("belong")
        ? "File does not belong to this workspace"
        : "Invalid file path",
    });
  }

  let client;
  let config;
  try {
    ({ client, config } = await getOrgS3(
      opts.organizationId,
      opts.key,
      opts.s3Options,
    ));
  } catch (error) {
    throw toApiErrorFromS3(error);
  }

  // If-Range: honor Range only on exact strong-validator match (`*` always
  // matches an existing object); anything else serves the full 200 so stale
  // byte windows never splice across an in-place overwrite.
  let effectiveRange = range;
  const ifRange = opts.ifRange?.trim();
  if (range && ifRange && ifRange !== "*") {
    // Always revalidate for If-Range: a cached ETag up to 60s old could match
    // a just-overwritten object and splice a range of the new bytes.
    const current = await probeEtag(client, config, opts.key);
    if (!current || ifRange !== current) {
      effectiveRange = undefined;
    }
  }

  // 304 without body: always revalidate. A cached ETag up to 60s old could
  // match a just-overwritten object and keep stale bytes on the client.
  if (opts.ifNoneMatch && !range) {
    const probed = await probeEtag(client, config, opts.key);
    if (probed && ifNoneMatchSatisfied(opts.ifNoneMatch, probed)) {
      return notModified(probed, cacheControl);
    }
  }

  let object;
  try {
    object = await client.send(
      new GetObjectCommand({
        Bucket: config.bucket,
        Key: opts.key,
        ...(effectiveRange ? { Range: effectiveRange } : {}),
      }),
    );
  } catch (error) {
    if (isS3RangeError(error)) {
      let size: number | undefined;
      try {
        const head = await client.send(
          new HeadObjectCommand({ Bucket: config.bucket, Key: opts.key }),
        );
        size = head.ContentLength;
      } catch {
        size = undefined;
      }
      return new NextResponse(null, {
        status: 416,
        headers: {
          "Content-Range": `bytes */${size ?? "*"}`,
        },
      });
    }

    throw toApiErrorFromS3(error);
  }

  if (!object.Body) {
    throw new ApiError({
      code: "not_found",
      message: "File not found",
    });
  }

  const headers = new Headers();
  const contentType =
    opts.mime && opts.mime !== "application/octet-stream"
      ? opts.mime
      : object.ContentType || opts.mime || "application/octet-stream";
  headers.set("Content-Type", contentType);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", cacheControl);
  headers.set("Vary", "Range");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");

  // Relaying does not change the bytes, so the S3 ETag validates them. Multipart ETags are not
  // entity hashes, so identical re-uploads can miss the 304 - a wasted body, never a wrong one.
  const etag = quotedEtag(object.ETag);
  if (etag) headers.set("ETag", etag);

  if (
    etag &&
    shouldReturnNotModified({
      etag,
      range: effectiveRange,
      ifNoneMatch: opts.ifNoneMatch,
    })
  ) {
    destroyBody(object.Body);
    return notModified(etag, cacheControl);
  }

  // Stored-XSS hardening: scriptable types (SVG/HTML/XML/…) are forced to download;
  // inline they'd execute in the app origin (CSP allows `unsafe-inline`).
  const effectiveDisposition = resolveStreamDisposition(
    opts.disposition,
    contentType,
    opts.key,
  );

  // Even for safe inline content, sandbox it so nothing nested in the payload
  // (or a future bug) can script or navigate the origin.
  headers.set("Content-Security-Policy", STREAM_CSP);

  if (object.ContentLength != null) {
    headers.set("Content-Length", String(object.ContentLength));
  }

  if (object.ContentRange) {
    headers.set("Content-Range", object.ContentRange);
  }

  headers.set(
    "Content-Disposition",
    buildContentDisposition(effectiveDisposition, opts.fileName),
  );

  const status = range && object.ContentRange ? 206 : 200;

  return new NextResponse(toWebStream(object.Body), {
    status,
    headers,
  });
}
