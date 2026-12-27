import "server-only";

import { open } from "node:fs/promises";
import yauzl from "yauzl";

import { toError } from "@/lib/utils/async/toError";
import { formatFileSize } from "@/lib/utils/text/format";
import { normalizeFolderPath } from "@/lib/utils/upload/paths";

import { abortReason } from "./concurrency";
import { classifyZipEntry } from "./entryClassifier";
import { UNZIP_MAX_ENTRIES, UNZIP_MAX_ENTRY_BYTES } from "./limits";
import { sanitizeZipEntryPath } from "./pathSanitize";
import { UnzipCancelledError, UnzipRejectedError } from "./rejection";
import {
  isDirectoryEntry,
  isEncryptedEntry,
  isRegularFileEntry,
  usableDeclaredSize,
} from "./zip";

export type PlannedEntry = {
  index: number;
  rawName: string;
  path: string;
  fileName: string;
  folderPath: string | null;
  type: string | null;
  contentType: string | null;
  compressedSize: number;
  uncompressedSize: number;
  crc32: number;
};

type PlannedOutcome =
  | { kind: "extract"; entry: PlannedEntry }
  | { kind: "skip"; path: string; reason: string }
  | { kind: "fail"; path: string; reason: string };

type UnzipPlan = {
  planned: PlannedOutcome[];
  declaredTotal: number;
  /** True when iteration stopped at the entry cap; the task rejects the job. */
  tooManyEntries: boolean;
};

export type RawZipEntry = {
  rawName: string;
  generalPurposeBitFlag: number;
  externalFileAttributes: number;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  crc32: number;
};

type PlanUnzipOptions = {
  signal?: AbortSignal | undefined;
};

export function openZip(tmpPath: string): Promise<yauzl.ZipFile> {
  return new Promise((resolve, reject) => {
    yauzl.open(
      tmpPath,
      // validateEntrySizes verifies decompressed byte counts against the
      // central directory; CRC-32 is verified by our stream guards
      // (entryLimitsTransform) against the planned entry.crc32.
      { lazyEntries: true, decodeStrings: true, validateEntrySizes: true },
      (err, zipfile) => {
        if (err) return reject(err);
        resolve(zipfile);
      },
    );
  });
}

const EOCD_SIGNATURE = 0x06054b50;
const ZIP64_EOCD_LOCATOR_SIGNATURE = 0x07064b50;
const ZIP64_EOCD_SIGNATURE = 0x06064b50;
const EOCD_MIN_SIZE = 22;
const ZIP64_LOCATOR_SIZE = 20;
const ZIP64_EOCD_RECORD_SIZE = 56;
const EOCD_SEARCH_WINDOW = ZIP64_LOCATOR_SIZE + EOCD_MIN_SIZE + 0xffff;

/** Declared entry count from the ZIP64/EOCD tail, read without opening the archive; null = undeterminable
 * (callers fall back to yauzl). */
export async function readDeclaredZipEntryCount(
  tmpPath: string,
): Promise<number | null> {
  const handle = await open(tmpPath, "r");
  try {
    const { size } = await handle.stat();
    if (size < EOCD_MIN_SIZE) return null;
    const windowSize = Math.min(EOCD_SEARCH_WINDOW, size);
    const buffer = Buffer.alloc(windowSize);
    const { bytesRead } = await handle.read(
      buffer,
      0,
      windowSize,
      size - windowSize,
    );
    if (bytesRead < EOCD_MIN_SIZE) return null;
    const tail = buffer.subarray(0, bytesRead);
    for (let i = tail.length - EOCD_MIN_SIZE; i >= 0; i--) {
      if (tail.readUInt32LE(i) !== EOCD_SIGNATURE) continue;
      // A signature inside the comment is not an EOCD; the comment length
      // must account for every trailing byte. On mismatch, defer to yauzl.
      if (tail.readUInt16LE(i + 20) !== tail.length - i - EOCD_MIN_SIZE) {
        return null;
      }
      if (
        i >= ZIP64_LOCATOR_SIZE &&
        tail.readUInt32LE(i - ZIP64_LOCATOR_SIZE) ===
          ZIP64_EOCD_LOCATOR_SIGNATURE
      ) {
        const locator = tail.subarray(i - ZIP64_LOCATOR_SIZE, i);
        const zip64Offset = locator.readBigUInt64LE(8);
        if (zip64Offset + BigInt(ZIP64_EOCD_RECORD_SIZE) > BigInt(size)) {
          return null;
        }
        const record = Buffer.alloc(ZIP64_EOCD_RECORD_SIZE);
        const { bytesRead: recordBytes } = await handle.read(
          record,
          0,
          ZIP64_EOCD_RECORD_SIZE,
          Number(zip64Offset),
        );
        if (
          recordBytes < ZIP64_EOCD_RECORD_SIZE ||
          record.readUInt32LE(0) !== ZIP64_EOCD_SIGNATURE
        ) {
          return null;
        }
        const count = record.readBigUInt64LE(32);
        return count > BigInt(Number.MAX_SAFE_INTEGER)
          ? Number.MAX_SAFE_INTEGER
          : Number(count);
      }
      const count = tail.readUInt16LE(i + 10);
      // 0xFFFF is the ZIP64 sentinel; without a locator it cannot be trusted.
      return count === 0xffff ? null : count;
    }
    return null;
  } finally {
    await handle.close();
  }
}

/** Format errors are deterministic for identical bytes: business rejection, not infra retry.
 * Filesystem errors stay retryable; cancellation passes through. */
function translatePlanError(error: unknown): unknown {
  if (error instanceof UnzipCancelledError) return error;
  if (error instanceof Error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (
      code === "ENOENT" ||
      code === "EACCES" ||
      code === "EPERM" ||
      code === "EIO" ||
      code === "ENOSPC"
    ) {
      return error;
    }
    const m = error.message;
    // yauzl validates names while walking the directory and aborts the whole
    // archive on traversal/absolute entries — reject with a clear message
    // rather than extracting around a hostile entry.
    if (
      m.includes("invalid relative path") ||
      m.includes("absolute path") ||
      m.includes("invalid characters in fileName")
    ) {
      return new UnzipRejectedError(
        "The archive contains unsafe file paths (traversal or absolute paths) and was rejected.",
      );
    }
    return new UnzipRejectedError(m);
  }
  return error;
}

export async function collectZipEntries(
  tmpPath: string,
  options: {
    maxEntries?: number | undefined;
    signal?: AbortSignal | undefined;
  } = {},
): Promise<{ entries: RawZipEntry[]; tooManyEntries: boolean }> {
  const maxEntries = options.maxEntries ?? UNZIP_MAX_ENTRIES;
  const entries: RawZipEntry[] = [];
  let seen = 0;
  let tooManyEntries = false;
  const signal = options.signal;

  // Cheap fail-closed preflight: a declared count over the cap rejects the
  // job without walking the central directory entry by entry.
  const declaredCount = await readDeclaredZipEntryCount(tmpPath).catch(
    () => null,
  );
  if (declaredCount != null && declaredCount > maxEntries) {
    return { entries, tooManyEntries: true };
  }

  try {
    const zipfile = await openZip(tmpPath);
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const fail = (error: unknown) => {
        if (settled) return;
        settled = true;
        try {
          zipfile.close();
        } catch {
          // already closed
        }
        reject(toError(error));
      };
      zipfile.on("error", fail);
      zipfile.on("end", finish);
      zipfile.on("entry", (entry: yauzl.Entry) => {
        if (signal?.aborted) {
          fail(abortReason(signal));
          return;
        }
        seen += 1;
        if (seen > maxEntries) {
          tooManyEntries = true;
          try {
            zipfile.close();
          } catch {
            // already closed
          }
          finish();
          return;
        }
        entries.push({
          rawName: entry.fileName,
          generalPurposeBitFlag: entry.generalPurposeBitFlag,
          externalFileAttributes: entry.externalFileAttributes,
          compressionMethod: entry.compressionMethod,
          compressedSize: entry.compressedSize,
          uncompressedSize: entry.uncompressedSize,
          crc32: entry.crc32,
        });
        zipfile.readEntry();
      });
      if (signal?.aborted) {
        fail(abortReason(signal));
        return;
      }
      zipfile.readEntry();
    });
  } catch (error) {
    throw translatePlanError(error);
  }

  return { entries, tooManyEntries };
}

export function parseZipEntryMetadata(raw: RawZipEntry): PlannedOutcome | null {
  const rawName = raw.rawName;
  if (isDirectoryEntry(rawName)) return null;
  if (isEncryptedEntry(raw.generalPurposeBitFlag)) {
    return { kind: "skip", path: rawName, reason: "encrypted entry" };
  }
  if (!isRegularFileEntry(raw.externalFileAttributes)) {
    return { kind: "skip", path: rawName, reason: "symlink or special file" };
  }
  // yauzl decompresses only stored (0) and deflate (8); anything else
  // (bzip2/LZMA/Deflate64 in .zipx-style archives) is skipped up front
  // instead of failing mid-extraction.
  if (raw.compressionMethod !== 0 && raw.compressionMethod !== 8) {
    return {
      kind: "skip",
      path: rawName,
      reason: `unsupported compression method (${raw.compressionMethod})`,
    };
  }

  const sanitized = sanitizeZipEntryPath(rawName);
  if (!sanitized.ok) {
    return { kind: "skip", path: rawName, reason: sanitized.reason };
  }

  const classified = classifyZipEntry(sanitized.fileName);
  if (classified.kind === "skip") {
    return { kind: "skip", path: rawName, reason: classified.reason };
  }

  // A declared uncompressed size of exactly 0 is an empty entry (an empty
  // deflate stream still occupies bytes, so compressed size varies). The
  // ZIP64 sentinel 0xffffffff is not 0 and keeps the streaming-guard path.
  if (raw.uncompressedSize === 0) {
    return { kind: "skip", path: rawName, reason: "empty file" };
  }

  // Declared sizes are a pre-filter; stream guards enforce real bytes.
  const declaredSize = usableDeclaredSize(raw.uncompressedSize);
  if (declaredSize > UNZIP_MAX_ENTRY_BYTES) {
    return {
      kind: "fail",
      path: rawName,
      reason: `File is larger than the ${formatFileSize(UNZIP_MAX_ENTRY_BYTES)} per-file extraction limit`,
    };
  }

  return {
    kind: "extract",
    entry: {
      index: 0,
      rawName,
      path: sanitized.dirs.concat(sanitized.fileName).join("/"),
      fileName: sanitized.fileName,
      folderPath: sanitized.dirs.length
        ? normalizeFolderPath(sanitized.dirs.join("/"))
        : null,
      type: classified.type,
      contentType: classified.contentType,
      compressedSize: raw.compressedSize,
      uncompressedSize: raw.uncompressedSize,
      crc32: raw.crc32,
    },
  };
}

export async function planUnzipEntries(
  tmpPath: string,
  options: PlanUnzipOptions = {},
): Promise<UnzipPlan> {
  const { entries, tooManyEntries } = await collectZipEntries(tmpPath, options);

  // Metadata parsing is synchronous string work; a direct loop with abort
  // checks replaces a worker pool. The caller's timeout signal bounds the
  // whole plan (collection included).
  const planned: PlannedOutcome[] = [];
  for (const raw of entries) {
    if (options.signal?.aborted) {
      throw abortReason(options.signal);
    }
    const outcome = parseZipEntryMetadata(raw);
    if (outcome !== null) planned.push(outcome);
  }
  let index = 1;
  let declaredTotal = 0;
  for (const outcome of planned) {
    if (outcome.kind === "extract") {
      outcome.entry.index = index;
      declaredTotal += usableDeclaredSize(outcome.entry.uncompressedSize);
    }
    index += 1;
  }

  return { planned, declaredTotal, tooManyEntries };
}
