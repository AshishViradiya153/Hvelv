import { defined } from "@/lib/defined";

/** Cap each ranged read - pdf.js fans out requests; this limits abuse per request. */
const MAX_RANGE_BYTES = 32 * 1024 * 1024;
const MAX_BYTE_OFFSET = Number.MAX_SAFE_INTEGER;
export class InvalidRangeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidRangeError";
  }
}
/** Only single `bytes=` ranges are accepted (pdf.js uses one at a time). */
export function parseRangeHeader(
  header: string | null | undefined,
): string | undefined {
  if (header == null) {
    return undefined;
  }
  const trimmed = header.trim();
  if (!trimmed) {
    return undefined;
  }
  const prefixMatch = /^bytes=(.+)$/i.exec(trimmed);
  if (!prefixMatch) {
    throw new InvalidRangeError("Invalid Range header");
  }
  const spec = defined(prefixMatch[1]).trim();
  if (spec.includes(",")) {
    throw new InvalidRangeError("Multiple byte ranges are not supported");
  }
  const suffixMatch = /^-(\d+)$/.exec(spec);
  if (suffixMatch) {
    const suffix = parseByteOffset(defined(suffixMatch[1]));
    if (suffix === 0) {
      throw new InvalidRangeError("Invalid Range header");
    }
    assertRangeCap(suffix);
    return `bytes=-${suffix}`;
  }
  const openEndedMatch = /^(\d+)-$/.exec(spec);
  if (openEndedMatch) {
    const start = parseByteOffset(defined(openEndedMatch[1]));
    if (start > MAX_BYTE_OFFSET - MAX_RANGE_BYTES) {
      throw new InvalidRangeError("Invalid Range header");
    }
    return `bytes=${start}-${start + MAX_RANGE_BYTES - 1}`;
  }
  const closedMatch = /^(\d+)-(\d+)$/.exec(spec);
  if (!closedMatch) {
    throw new InvalidRangeError("Invalid Range header");
  }
  const start = parseByteOffset(defined(closedMatch[1]));
  const end = parseByteOffset(defined(closedMatch[2]));
  if (start > end) {
    throw new InvalidRangeError("Invalid Range header");
  }
  assertRangeCap(end - start + 1);
  return `bytes=${start}-${end}`;
}
function parseByteOffset(value: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > MAX_BYTE_OFFSET) {
    throw new InvalidRangeError("Invalid Range header");
  }
  return parsed;
}
function assertRangeCap(length: number): void {
  if (length > MAX_RANGE_BYTES) {
    throw new InvalidRangeError("Requested byte range is too large");
  }
}
