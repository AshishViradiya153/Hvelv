import "server-only";

import {
  Transform,
  Writable,
  type Readable,
  type TransformCallback,
} from "node:stream";
import { pipeline } from "node:stream/promises";

import { formatFileSize } from "@/lib/utils/text/format";

import { createCrc32 } from "./crc32";
import {
  MAX_UNZIP_BYTES,
  UNZIP_MAX_COMPRESSION_RATIO,
  UNZIP_MAX_ENTRY_BYTES,
  UNZIP_RATIO_MIN_OUTPUT_BYTES,
} from "./limits";
import { UnzipCancelledError, UnzipRejectedError } from "./rejection";
import { UNZIP_MAX_UPLOAD_BYTES } from "./uploadLimit";

export function isDirectoryEntry(rawName: string): boolean {
  return rawName.endsWith("/") || rawName.endsWith("\\");
}

/** POSIX file type from the high 16 bits of external attributes. */
function entryFileType(externalFileAttributes: number): number {
  return (externalFileAttributes >>> 16) & 0xf000;
}

/** Regular files only; mode 0 = writer left type unset (DOS-era). FIFO/device/socket never materialize. */
export function isRegularFileEntry(externalFileAttributes: number): boolean {
  const type = entryFileType(externalFileAttributes);
  return type === 0 || type === 0x8000;
}

/** Encrypted: general-purpose bit flag bit 0. */
export function isEncryptedEntry(generalPurposeBitFlag: number): boolean {
  return (generalPurposeBitFlag & 0x1) === 0x1;
}

/** Streaming zips declare 0 or 0xFFFFFFFF; only real sizes are enforceable. */
function shouldEnforceRatio(compressedSize: number): boolean {
  return compressedSize > 0 && compressedSize < 0xffffffff;
}

/** Early-abort heuristic, not the hard bound: judged only past UNZIP_RATIO_MIN_OUTPUT_BYTES with known
 * compressed size; unknown sizes rely on the absolute caps. */
export function exceedsCompressionRatio(
  outputBytes: number,
  compressedSize: number,
): boolean {
  if (!shouldEnforceRatio(compressedSize)) return false;
  if (outputBytes < UNZIP_RATIO_MIN_OUTPUT_BYTES) return false;
  const ratioFloor =
    Math.max(compressedSize, 1024) * UNZIP_MAX_COMPRESSION_RATIO;
  return outputBytes > ratioFloor;
}

export function usableDeclaredSize(size: number): number {
  return size > 0 && size < 0xffffffff ? size : 0;
}

export function entryLimitsTransform(opts: {
  compressedSize: number;
  totalExtracted: { bytes: number };
  actual?: { bytes: number } | undefined;
  /** Enforce actual bytes for buffered callers. */
  maxEntryBytes?: number | undefined;
  maxArchiveBytes?: number | undefined;
  /** Checked per chunk so a large in-flight entry aborts promptly on cancel. */
  shouldAbort?: (() => boolean) | undefined;
  /** Expected CRC-32 of the decompressed entry (central directory). */
  expectedCrc32?: number | undefined;
}): Transform {
  const { compressedSize, totalExtracted, actual, shouldAbort } = opts;
  const expectedCrc32 = opts.expectedCrc32;
  const crc = expectedCrc32 !== undefined ? createCrc32() : null;
  const maxEntryBytes = Math.min(
    opts.maxEntryBytes ?? UNZIP_MAX_ENTRY_BYTES,
    UNZIP_MAX_ENTRY_BYTES,
  );
  const maxArchiveBytes = opts.maxArchiveBytes ?? MAX_UNZIP_BYTES;
  let bytes = 0;
  const totalLimitMessage = `Archive exceeds the ${formatFileSize(maxArchiveBytes)} total extraction limit`;

  return new Transform({
    transform(
      chunk: Buffer,
      _encoding: BufferEncoding,
      callback: TransformCallback,
    ) {
      if (shouldAbort?.()) {
        callback(new UnzipCancelledError());
        return;
      }
      bytes += chunk.length;
      totalExtracted.bytes += chunk.length;
      crc?.update(chunk);
      if (actual) actual.bytes = bytes;
      if (bytes > maxEntryBytes) {
        callback(
          new RangeError(
            maxEntryBytes < UNZIP_MAX_ENTRY_BYTES
              ? "File exceeds the in-memory buffering limit"
              : `File is larger than the ${formatFileSize(UNZIP_MAX_ENTRY_BYTES)} per-file extraction limit`,
          ),
        );
        return;
      }
      if (exceedsCompressionRatio(bytes, compressedSize)) {
        callback(
          new RangeError("File is too highly compressed (possible zip bomb)"),
        );
        return;
      }
      if (totalExtracted.bytes > maxArchiveBytes) {
        callback(new RangeError(totalLimitMessage));
        return;
      }
      callback(null, chunk);
    },
    flush(callback) {
      // Same-length corruption passes every size guard; CRC-32 is the
      // integrity check yauzl deliberately leaves to callers.
      if (
        crc &&
        expectedCrc32 !== undefined &&
        crc.digest() !== expectedCrc32 >>> 0
      ) {
        callback(
          new UnzipRejectedError(
            "Archive entry failed its CRC check (corrupt archive) and was rejected.",
          ),
        );
        return;
      }
      callback();
    },
  });
}

export function zipUploadLimitTransform(): Transform {
  return byteLimitTransform(
    UNZIP_MAX_UPLOAD_BYTES,
    `ZIP file exceeds the ${formatFileSize(UNZIP_MAX_UPLOAD_BYTES)} upload limit`,
  );
}

type EntryLimitOptions = {
  compressedSize: number;
  totalExtracted: { bytes: number };
  maxEntryBytes?: number | undefined;
  maxArchiveBytes?: number | undefined;
  shouldAbort?: (() => boolean) | undefined;
  expectedCrc32?: number | undefined;
};

/** Pipe a source through the entry-limit guards, forwarding source `error` events — `pipe`
 * alone does not, and an unhandled error crashes the process. */
export function limitEntryStream(
  source: Readable,
  opts: EntryLimitOptions,
): { stream: Transform; actual: { bytes: number } } {
  const actual = { bytes: 0 };
  const stream = source.pipe(entryLimitsTransform({ ...opts, actual }));
  source.on("error", (error: Error) => {
    stream.destroy(error);
  });
  return { stream, actual };
}

/** Buffer a limited entry stream fully in memory, rejecting on any error. */
export async function collectStreamWithLimits(
  source: Readable,
  opts: EntryLimitOptions,
): Promise<{ buffer: Buffer; bytes: number }> {
  const { stream, actual } = limitEntryStream(source, opts);
  const chunks: Buffer[] = [];
  await pipeline(
    stream,
    new Writable({
      write(chunk: Buffer, _encoding, callback) {
        chunks.push(Buffer.from(chunk));
        callback();
      },
    }),
  );
  return { buffer: Buffer.concat(chunks), bytes: actual.bytes };
}

function byteLimitTransform(maxBytes: number, message: string): Transform {
  let bytes = 0;
  return new Transform({
    transform(
      chunk: Buffer,
      _encoding: BufferEncoding,
      callback: TransformCallback,
    ) {
      bytes += chunk.length;
      if (bytes > maxBytes) {
        callback(new RangeError(message));
        return;
      }
      callback(null, chunk);
    },
  });
}
