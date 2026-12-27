export interface CappedReadSource {
  body: ReadableStream<Uint8Array> | null;
  headers: Headers;
}

export interface CappedReadErrors {
  onTooLarge: () => Error;
  onInvalidLimit?: (() => Error) | undefined;
}

export function declaredExceeds(headers: Headers, maxBytes: number): boolean {
  const declared = headers.get("content-length");
  if (declared === null) return false;
  const size = Number(declared);
  return !Number.isSafeInteger(size) || size < 0 || size > maxBytes;
}

export async function readCappedBytesCore(
  source: CappedReadSource,
  maxBytes: number,
  errors: CappedReadErrors,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) {
    await source.body?.cancel().catch(() => undefined);
    throw (
      errors.onInvalidLimit ??
      (() => new RangeError("Invalid response byte limit"))
    )();
  }

  if (declaredExceeds(source.headers, maxBytes)) {
    if (source.body && !source.body.locked) {
      await source.body.cancel().catch(() => undefined);
    }
    throw errors.onTooLarge();
  }

  if (!source.body) return new Uint8Array(0);

  const reader = source.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let completed = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        completed = true;
        break;
      }
      total += value.byteLength;
      if (total > maxBytes) throw errors.onTooLarge();
      chunks.push(value);
    }
  } finally {
    if (!completed) await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function tooLargeError(label: string, maxBytes: number): Error {
  const limit =
    maxBytes < 1024 * 1024
      ? `${maxBytes} bytes`
      : `${Math.round(maxBytes / (1024 * 1024))}MB`;
  return new Error(`${label} is too large to preview (limit ${limit}).`);
}

export async function readCappedResponseBytes(
  response: Response,
  maxBytes: number,
  label: string,
): Promise<Uint8Array<ArrayBuffer>> {
  return readCappedBytesCore(response, maxBytes, {
    onTooLarge: () => tooLargeError(label, maxBytes),
  });
}
