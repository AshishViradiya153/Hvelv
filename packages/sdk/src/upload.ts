import { abortError, createTimeoutSignal, sleep } from "./abort.js";
import { toRequestBody } from "./body.js";
import type { HvelvClient } from "./client.js";
import { HvelvError, HvelvUploadError } from "./errors.js";
import type { OperationBody, OperationResult } from "./operation.js";
import type { RequestOptions } from "./request.js";
import { backoffDelay, RETRYABLE_STATUSES, retryAfterMs } from "./retry.js";

export interface UploadStream {
  stream: ReadableStream<Uint8Array>;
  /** Exact total bytes in the stream. */
  size: number;
}

export type UploadData = Uint8Array | ArrayBuffer | Blob | UploadStream;

export interface UploadDocumentInput {
  data: UploadData;
  fileName: string;
  contentType?: string | undefined;
  name?: string | undefined;
  folderId?: string | null | undefined;
  tagIds?: string[] | undefined;
}

export interface UploadDocumentVersionInput {
  data: UploadData;
  fileName: string;
  contentType?: string | undefined;
  versionName?: string | undefined;
}

export interface UploadOptions extends RequestOptions {
  fetch?: typeof globalThis.fetch | undefined;
  /** Parallel presigned PUTs for in-memory data. Default 3. */
  concurrency?: number | undefined;
}

const CONTENT_TYPES: Record<string, string> = {
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  gif: "image/gif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  json: "application/json",
  md: "text/markdown",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  pdf: "application/pdf",
  png: "image/png",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  svg: "image/svg+xml",
  txt: "text/plain",
  webp: "image/webp",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xml: "application/xml",
  zip: "application/zip",
};

type Part = OperationResult<"createUpload">["parts"][number];

function contentTypeFor(fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  return CONTENT_TYPES[extension] ?? "application/octet-stream";
}

function isUploadStream(
  data: UploadData | null | undefined,
): data is UploadStream {
  if (typeof data !== "object" || data === null || !("stream" in data)) {
    return false;
  }
  const stream: unknown = (data as { stream?: unknown }).stream;
  return (
    typeof stream === "object" &&
    stream !== null &&
    typeof (stream as ReadableStream<Uint8Array>).getReader === "function"
  );
}

async function toBytes(
  data: Uint8Array | ArrayBuffer | Blob | null | undefined,
): Promise<Uint8Array> {
  if (data === null || data === undefined) {
    throw new HvelvUploadError("Upload data is required.");
  }
  if (data instanceof Uint8Array) return data;
  if (
    data instanceof ArrayBuffer ||
    Object.prototype.toString.call(data) === "[object ArrayBuffer]"
  ) {
    return new Uint8Array(data as ArrayBuffer);
  }
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  try {
    return new Uint8Array(await data.arrayBuffer());
  } catch (cause) {
    throw new HvelvUploadError("Could not read upload data.", { cause });
  }
}

function withAbort<T>(
  promise: Promise<T>,
  signal: AbortSignal | undefined,
): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError(signal));
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      cleanup();
      reject(abortError(signal));
    };
    const cleanup = () => signal.removeEventListener("abort", onAbort);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        cleanup();
        resolve(value);
      },
      (error: unknown) => {
        cleanup();
        reject(
          error instanceof Error
            ? error
            : new Error("Upload read failed.", { cause: error }),
        );
      },
    );
  });
}

async function putPart(input: {
  fetch: typeof globalThis.fetch;
  headers: Record<string, string>;
  part: Part;
  chunk: Uint8Array;
  signal?: AbortSignal | undefined;
  timeout: number;
  maxRetries: number;
  retryBaseDelay: number;
  maxRetryDelay: number;
}): Promise<void> {
  let attempt = 0;
  for (;;) {
    const timeoutSignal = createTimeoutSignal(input.signal, input.timeout);
    let response: Response;
    try {
      response = await input.fetch(input.part.url, {
        method: "PUT",
        headers: input.headers,
        body: toRequestBody(input.chunk),
        signal: timeoutSignal.signal,
      });
    } catch (cause) {
      timeoutSignal.cleanup();
      if (input.signal?.aborted) throw abortError(input.signal);
      const error = new HvelvUploadError(
        `Upload part ${input.part.partNumber} failed to reach storage.`,
        { cause },
      );
      if (attempt >= input.maxRetries) throw error;
      await sleep(
        backoffDelay(attempt, input.retryBaseDelay, input.maxRetryDelay),
        input.signal,
      );
      attempt += 1;
      continue;
    }
    timeoutSignal.cleanup();
    if (response.ok) return;
    const body = await response.text().catch(() => "");
    const error = new HvelvUploadError(
      `Upload part ${input.part.partNumber} failed with status ${response.status}.`,
      { status: response.status, body },
    );
    if (
      !RETRYABLE_STATUSES.has(response.status) ||
      attempt >= input.maxRetries
    ) {
      throw error;
    }
    const retryAfter = retryAfterMs(response.headers);
    if (retryAfter !== undefined && retryAfter > input.maxRetryDelay) {
      throw error;
    }
    const delay =
      retryAfter ??
      backoffDelay(attempt, input.retryBaseDelay, input.maxRetryDelay);
    await sleep(delay, input.signal);
    attempt += 1;
  }
}

function orderedParts(parts: Part[]): Part[] {
  return [...parts].sort((left, right) => left.partNumber - right.partNumber);
}

async function putParts(input: {
  fetch: typeof globalThis.fetch;
  headers: Record<string, string>;
  parts: Part[];
  bytes: Uint8Array;
  concurrency: number;
  signal?: AbortSignal | undefined;
  timeout: number;
  maxRetries: number;
  retryBaseDelay: number;
  maxRetryDelay: number;
}): Promise<void> {
  const ordered = orderedParts(input.parts);
  let offset = 0;
  const work = ordered.map((part) => {
    const chunk = input.bytes.subarray(offset, offset + part.size);
    offset += part.size;
    return { part, chunk };
  });
  let next = 0;
  let failure: HvelvError | undefined;
  const hasFailed = () => failure !== undefined;
  const controller = new AbortController();
  const onAbort = () => controller.abort(input.signal?.reason);
  if (input.signal) {
    if (input.signal.aborted) onAbort();
    else input.signal.addEventListener("abort", onAbort, { once: true });
  }
  const worker = async () => {
    while (!hasFailed()) {
      const index = next;
      next += 1;
      const item = work[index];
      if (!item) return;
      try {
        await putPart({
          ...input,
          signal: controller.signal,
          part: item.part,
          chunk: item.chunk,
        });
      } catch (error) {
        if (!hasFailed()) {
          failure =
            error instanceof HvelvError
              ? error
              : new HvelvUploadError("Upload part failed.", { cause: error });
          controller.abort(failure);
        }
        return;
      }
    }
  };
  const requested = Number.isFinite(input.concurrency)
    ? Math.floor(input.concurrency)
    : 3;
  const workers = Math.max(1, Math.min(requested, work.length));
  try {
    await Promise.all(Array.from({ length: workers }, worker));
  } finally {
    input.signal?.removeEventListener("abort", onAbort);
  }
  if (failure) throw failure;
}

type StreamReadResult =
  | { done: false; value: Uint8Array }
  | { done: true; value?: Uint8Array | undefined };

class StreamPartReader {
  private readonly reader: ReadableStreamDefaultReader<Uint8Array>;
  private buffered: Uint8Array = new Uint8Array(0);

  constructor(reader: ReadableStreamDefaultReader<Uint8Array>) {
    this.reader = reader;
  }

  private async readOnce(
    signal: AbortSignal | undefined,
    timeout: number,
  ): Promise<StreamReadResult> {
    const timeoutSignal = createTimeoutSignal(signal, timeout);
    try {
      return await withAbort(this.reader.read(), timeoutSignal.signal);
    } catch (cause) {
      if (timeoutSignal.timedOut()) {
        throw new HvelvUploadError("Upload stream read timed out.", {
          cause,
        });
      }
      if (signal?.aborted) throw abortError(signal);
      throw cause;
    } finally {
      timeoutSignal.cleanup();
    }
  }

  async read(
    size: number,
    signal: AbortSignal | undefined,
    timeout: number,
  ): Promise<Uint8Array> {
    const output = new Uint8Array(size);
    let filled = 0;
    if (this.buffered.length > 0) {
      const take = Math.min(this.buffered.length, size);
      output.set(this.buffered.subarray(0, take));
      this.buffered = this.buffered.subarray(take);
      filled = take;
    }
    while (filled < size) {
      const { done, value } = await this.readOnce(signal, timeout);
      if (done) {
        throw new HvelvUploadError(
          "Upload stream ended before the declared size.",
        );
      }
      if (value.length === 0) continue;
      const take = Math.min(value.length, size - filled);
      output.set(value.subarray(0, take), filled);
      filled += take;
      if (take < value.length) this.buffered = value.subarray(take);
    }
    return output;
  }

  async assertDone(
    signal: AbortSignal | undefined,
    timeout: number,
  ): Promise<void> {
    if (this.buffered.length > 0) {
      throw new HvelvUploadError(
        "Upload stream is larger than the declared size.",
      );
    }
    const next = await this.readOnce(signal, timeout);
    if (!next.done) {
      throw new HvelvUploadError(
        "Upload stream is larger than the declared size.",
      );
    }
  }
}

async function putStreamParts(input: {
  fetch: typeof globalThis.fetch;
  headers: Record<string, string>;
  parts: Part[];
  stream: ReadableStream<Uint8Array>;
  signal?: AbortSignal | undefined;
  timeout: number;
  maxRetries: number;
  retryBaseDelay: number;
  maxRetryDelay: number;
}): Promise<void> {
  const rawReader = input.stream.getReader();
  const reader = new StreamPartReader(rawReader);
  try {
    for (const part of orderedParts(input.parts)) {
      if (input.signal?.aborted) throw abortError(input.signal);
      const chunk = await reader.read(part.size, input.signal, input.timeout);
      await putPart({ ...input, part, chunk });
    }
    await reader.assertDone(input.signal, input.timeout);
  } catch (error) {
    await rawReader.cancel().catch(() => {});
    throw error;
  } finally {
    rawReader.releaseLock();
  }
}

interface SplitUploadOptions {
  fetch: typeof globalThis.fetch | undefined;
  concurrency: number | undefined;
  request: RequestOptions | undefined;
}

function splitOptions(options: UploadOptions | undefined): SplitUploadOptions {
  if (!options) {
    return { fetch: undefined, concurrency: undefined, request: undefined };
  }
  const { fetch, concurrency, ...request } = options;
  return { fetch, concurrency, request };
}

async function createUploadAndPut(
  client: HvelvClient,
  input: {
    data: UploadData;
    fileName: string;
    contentType?: string | undefined;
  },
  options: SplitUploadOptions,
): Promise<OperationResult<"createUpload">> {
  let stream: UploadStream | undefined;
  let bytes: Uint8Array | undefined;
  let size: number;
  if (isUploadStream(input.data)) {
    stream = input.data;
    size = stream.size;
  } else if (input.data instanceof Blob) {
    stream = { stream: input.data.stream(), size: input.data.size };
    size = input.data.size;
  } else {
    bytes = await toBytes(input.data);
    size = bytes.byteLength;
  }
  if (!Number.isSafeInteger(size) || size <= 0) {
    throw new HvelvUploadError(
      "Upload size must be a positive integer number of bytes.",
    );
  }
  const upload = await client.documents.createUpload(
    {
      fileName: input.fileName,
      contentType: input.contentType ?? contentTypeFor(input.fileName),
      size,
    },
    options.request,
  );
  let planned = 0;
  for (const part of upload.parts) {
    if (!Number.isSafeInteger(part.size) || part.size <= 0) {
      throw new HvelvUploadError("Upload plan contains an invalid part size.");
    }
    planned += part.size;
    if (!Number.isSafeInteger(planned)) {
      throw new HvelvUploadError("Upload plan size overflows.");
    }
  }
  if (planned !== size) {
    throw new HvelvUploadError(
      "Upload plan does not cover the supplied file size.",
    );
  }
  const shared = {
    fetch: options.fetch ?? client.fetch,
    headers: upload.headers,
    parts: upload.parts,
    signal: options.request?.signal,
    timeout: options.request?.timeout ?? 0,
    maxRetries: options.request?.maxRetries ?? client.maxRetries,
    retryBaseDelay: client.retryBaseDelay,
    maxRetryDelay: client.maxRetryDelay,
  };
  if (stream) {
    await putStreamParts({ ...shared, stream: stream.stream });
  } else if (bytes) {
    await putParts({
      ...shared,
      bytes,
      concurrency: options.concurrency ?? 3,
    });
  }
  return upload;
}

export async function uploadDocument(
  client: HvelvClient,
  input: UploadDocumentInput,
  options?: UploadOptions,
): Promise<OperationResult<"createDocument">> {
  const split = splitOptions(options);
  const upload = await createUploadAndPut(client, input, split);
  const body: OperationBody<"createDocument"> = {
    uploadId: upload.uploadId,
    ...(input.name === undefined ? {} : { name: input.name }),
    ...(input.folderId === undefined ? {} : { folderId: input.folderId }),
    ...(input.tagIds === undefined ? {} : { tagIds: input.tagIds }),
  };
  return client.documents.create(body, split.request);
}

export async function uploadDocumentVersion(
  client: HvelvClient,
  documentId: string,
  input: UploadDocumentVersionInput,
  options?: UploadOptions,
): Promise<OperationResult<"addDocumentVersion">> {
  const split = splitOptions(options);
  const upload = await createUploadAndPut(client, input, split);
  const body: OperationBody<"addDocumentVersion"> = {
    uploadId: upload.uploadId,
    ...(input.versionName === undefined
      ? {}
      : { versionName: input.versionName }),
  };
  return client.documents.addVersion(documentId, body, split.request);
}
