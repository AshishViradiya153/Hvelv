import "server-only";

import { createWriteStream } from "node:fs";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

import type { StorageTarget } from "@hvelv/object-storage";

import type { JsonObject } from "@/lib/types/jsonValue";

import { getOrgS3 } from "./s3Client";
import { assertOrgObjectKey } from "./s3Key";

/** Convert an SDK body into a Node Readable without buffering it. */
function toNodeReadable(body: unknown): Readable {
  if (body instanceof Readable) return body;
  if (body instanceof Uint8Array) return Readable.from([body]);
  if (body && typeof (body as { pipe?: unknown }).pipe === "function") {
    return body as Readable;
  }
  if (
    body &&
    typeof (body as { transformToWebStream?: unknown }).transformToWebStream ===
      "function"
  ) {
    const web = (
      body as {
        transformToWebStream(): import("stream/web").ReadableStream<Uint8Array>;
      }
    ).transformToWebStream();
    return Readable.fromWeb(web);
  }
  if (
    body &&
    typeof (body as { [Symbol.asyncIterator]?: unknown })[
      Symbol.asyncIterator
    ] === "function"
  ) {
    return Readable.from(body as AsyncIterable<Uint8Array>, {
      objectMode: false,
    });
  }
  throw new Error("Unsupported stream body");
}

/** Default ceiling for worker-disk streaming (matches the import max). */
const DEFAULT_STREAM_TO_FILE_MAX_BYTES = 40 * 1024 * 1024 * 1024;

/** Stream S3 → local file; returns bytes written (bounded memory + size). */
export async function streamS3ObjectToFile(opts: {
  filePath: string;
  organizationId: string;
  destinationPath: string;
  orgMetadata?: string | JsonObject | null | undefined;
  timeoutMs?: number | undefined;
  maxBytes?: number | undefined;
  target?: StorageTarget | undefined;
}): Promise<number> {
  assertOrgObjectKey(opts.organizationId, opts.filePath);
  const { client, config } = await getOrgS3(
    opts.organizationId,
    opts.filePath,
    {
      ...(opts.orgMetadata !== undefined
        ? { orgMetadata: opts.orgMetadata ?? null }
        : {}),
      ...(opts.target ? { target: opts.target } : {}),
    },
  );
  const maxBytes = opts.maxBytes ?? DEFAULT_STREAM_TO_FILE_MAX_BYTES;
  let expectedBytes: number | null = null;
  try {
    const head = await client.send(
      new HeadObjectCommand({ Bucket: config.bucket, Key: opts.filePath }),
    );
    expectedBytes = head.ContentLength ?? null;
    if (expectedBytes != null && expectedBytes > maxBytes) {
      throw new Error(
        `Object too large to stream to disk (${expectedBytes} > ${maxBytes} bytes)`,
      );
    }
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith("Object too large to stream to disk")
    ) {
      throw error;
    }
    // HEAD is advisory here; the GET + post-write check below still applies.
  }

  const response = await client.send(
    new GetObjectCommand({
      Bucket: config.bucket,
      Key: opts.filePath,
    }),
  );
  if (!response.Body) {
    throw new Error(`Failed to download file from S3: ${opts.filePath}`);
  }

  const readable = toNodeReadable(response.Body);

  let bytes = 0;
  const counter = new Transform({
    transform(chunk, _encoding, callback) {
      bytes += (chunk as Uint8Array).byteLength;
      if (bytes > maxBytes) {
        callback(
          new Error(
            `Object too large to stream to disk (${bytes} > ${maxBytes} bytes)`,
          ),
        );
        return;
      }
      callback(null, chunk);
    },
  });

  await pipeline(readable, counter, createWriteStream(opts.destinationPath), {
    ...(opts.timeoutMs != null && opts.timeoutMs > 0
      ? { signal: AbortSignal.timeout(opts.timeoutMs) }
      : {}),
  });

  if (expectedBytes != null && bytes !== expectedBytes) {
    throw new Error(
      `Streamed ${bytes} bytes but storage reported ${expectedBytes} for ${opts.filePath}`,
    );
  }
  return bytes;
}

const DEFAULT_DOWNLOAD_MAX_BYTES = 64 * 1024 * 1024;

export class ObjectTooLargeError extends Error {
  readonly bytes: number;
  readonly maxBytes: number;

  constructor(bytes: number, maxBytes: number) {
    super(`Object too large to buffer (${bytes} > ${maxBytes} bytes)`);
    this.name = "ObjectTooLargeError";
    this.bytes = bytes;
    this.maxBytes = maxBytes;
  }
}

export async function readS3BodyBytes(
  body: unknown,
  maxBytes: number,
): Promise<Buffer> {
  const readable = toNodeReadable(body);
  const chunks: Buffer[] = [];
  let total = 0;

  try {
    for await (const chunk of readable) {
      const bytes = Buffer.isBuffer(chunk)
        ? chunk
        : Buffer.from(chunk as Uint8Array);
      total += bytes.byteLength;
      if (total > maxBytes) {
        throw new ObjectTooLargeError(total, maxBytes);
      }
      chunks.push(bytes);
    }
  } catch (error) {
    readable.destroy();
    throw error;
  }

  return Buffer.concat(chunks, total);
}

export async function downloadFileFromS3(
  filePath: string,
  organizationId: string,
  options?: {
    timeoutMs?: number | undefined;
    orgMetadata?: string | JsonObject | null | undefined;
    maxBytes?: number | undefined;
    target?: import("@hvelv/object-storage").StorageTarget | undefined;
  },
): Promise<Buffer> {
  assertOrgObjectKey(organizationId, filePath);
  const maxBytes = options?.maxBytes ?? DEFAULT_DOWNLOAD_MAX_BYTES;
  const { client, config } = await getOrgS3(
    organizationId,
    filePath,
    options?.target
      ? { target: options.target }
      : options?.orgMetadata !== undefined
        ? { orgMetadata: options.orgMetadata ?? null }
        : {},
  );

  const command = new GetObjectCommand({
    Bucket: config.bucket,
    Key: filePath,
  });

  // Abort signal passed to the SDK — a timeout cancels the socket and partial body.
  const sendOptions =
    options?.timeoutMs != null && options.timeoutMs > 0
      ? { abortSignal: AbortSignal.timeout(options.timeoutMs) }
      : undefined;

  const response = await client.send(command, sendOptions);

  if (!response.Body) {
    throw new Error(`Failed to download file from S3: ${filePath}`);
  }

  if (response.ContentLength != null && response.ContentLength > maxBytes) {
    // Destroy so the unread body doesn't pool on the shared HTTP agent.
    (response.Body as { destroy?: (() => void) | undefined }).destroy?.();
    throw new ObjectTooLargeError(response.ContentLength, maxBytes);
  }

  return readS3BodyBytes(response.Body, maxBytes);
}
