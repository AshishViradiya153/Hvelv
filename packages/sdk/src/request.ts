import { abortError, createTimeoutSignal, sleep } from "./abort.js";
import { toRequestBody } from "./body.js";
import { unwrapEnvelope, type UnwrapEnvelope } from "./envelope.js";
import {
  HvelvAuthenticationError,
  HvelvConfigurationError,
  HvelvConflictError,
  HvelvConnectionError,
  HvelvError,
  HvelvNotFoundError,
  HvelvNotModifiedError,
  HvelvPermissionError,
  HvelvPlanLimitError,
  HvelvPreconditionFailedError,
  HvelvRateLimitError,
  HvelvServerError,
  HvelvTimeoutError,
  HvelvValidationError,
  type HvelvFieldIssue,
} from "./errors.js";
import { SDK_VERSION } from "./generated/version.js";
import {
  CursorPage,
  type CursorPageResponse,
  type PageFetcher,
} from "./pagination.js";
import {
  backoffDelay,
  DEFAULT_MAX_RETRY_DELAY,
  DEFAULT_RETRY_BASE_DELAY,
  RETRYABLE_STATUSES,
  retryAfterMs,
} from "./retry.js";

export const DEFAULT_BASE_URL = "https://app.hvelv.io/api/v1";
const DEFAULT_TIMEOUT = 60_000;
export const DEFAULT_MAX_RETRIES = 2;

export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
export type ResponseType = "auto" | "json" | "text" | "bytes";
export type HeadersInput = NonNullable<
  ConstructorParameters<typeof Headers>[0]
>;

export interface RequestInput {
  method: HttpMethod;
  path: string;
  pathParams?: Record<string, string | number | null | undefined> | undefined;
  query?: object | undefined;
  body?: unknown;
  headers?: HeadersInput | undefined;
  idempotencyKey?: string | false | undefined;
  ifMatch?: string | undefined;
  ifNoneMatch?: string | undefined;
  hvelvVersion?: string | null | undefined;
  signal?: AbortSignal | undefined;
  timeout?: number | undefined;
  maxRetries?: number | undefined;
  responseType?: ResponseType | undefined;
}

export type RequestOptions = Omit<
  RequestInput,
  "method" | "path" | "pathParams" | "query" | "body" | "responseType"
>;

export type RawRequestInput = RequestInput & { throwOnError?: boolean };

export interface HvelvRequestEvent {
  method: HttpMethod;
  url: string;
  attempt: number;
}

export interface HvelvResponseEvent {
  method: HttpMethod;
  url: string;
  status: number;
  attempt: number;
  requestId?: string;
  headers: Headers;
}

export interface HvelvRetryEvent {
  attempt: number;
  delayMs: number;
  error: HvelvError;
}

export interface HvelvHooks {
  onRequest?: (event: HvelvRequestEvent) => void;
  onResponse?: (event: HvelvResponseEvent) => void;
  onRetry?: (event: HvelvRetryEvent) => void;
}

export interface HvelvClientOptions {
  /** Organization API key. */
  apiKey: string;
  /** API root, e.g. `https://app.hvelv.io/api/v1`. */
  baseUrl?: string | undefined;
  /** Pin the API contract; `null` sends no version header. */
  apiVersion?: string | null | undefined;
  /** Per-attempt timeout in milliseconds. */
  timeout?: number | undefined;
  /** Retries after the first attempt. */
  maxRetries?: number | undefined;
  retryBaseDelay?: number | undefined;
  maxRetryDelay?: number | undefined;
  fetch?: typeof globalThis.fetch | undefined;
  headers?: HeadersInput | undefined;
  hooks?: HvelvHooks | undefined;
}

/** The transport surface resources are generated against. */
export interface RequestExecutor {
  request<T>(input: RequestInput): Promise<UnwrapEnvelope<T>>;
  requestBytes(input: RequestInput): Promise<Uint8Array>;
  requestPage<Page extends CursorPageResponse<Item>, Item>(
    input: RequestInput,
    fetchPage: PageFetcher<Item, Page>,
  ): Promise<CursorPage<Item, Page>>;
}

interface ResponseHandle {
  response: Response;
  release: () => void;
  releaseTimeout: () => void;
  timedOut: () => boolean;
  signal: AbortSignal;
}

interface ResolvedOptions {
  apiKey: string;
  baseUrl: string;
  apiVersion: string | null;
  timeout: number;
  maxRetries: number;
  retryBaseDelay: number;
  maxRetryDelay: number;
  fetch: typeof globalThis.fetch;
  headers: HeadersInput | undefined;
  hooks: HvelvHooks | undefined;
}

const MUTATING_METHODS = new Set<HttpMethod>([
  "POST",
  "PATCH",
  "PUT",
  "DELETE",
]);
const RETRYABLE_METHODS = new Set<HttpMethod>(["GET", "PUT", "DELETE"]);

function resolveOptions(options: HvelvClientOptions): ResolvedOptions {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new HvelvConfigurationError("Hvelv: `apiKey` is required.");
  }
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch (cause) {
    throw new HvelvConfigurationError(
      `Hvelv: invalid baseUrl ${JSON.stringify(baseUrl)}.`,
      { cause },
    );
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new HvelvConfigurationError("Hvelv: baseUrl must use http or https.");
  }
  if (parsed.search || parsed.hash) {
    throw new HvelvConfigurationError(
      "Hvelv: baseUrl must not include a query string or hash.",
    );
  }
  const fetchImpl = options.fetch ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    throw new HvelvConfigurationError(
      "Hvelv: no fetch implementation is available; pass `fetch`.",
    );
  }
  const timeout = options.timeout ?? DEFAULT_TIMEOUT;
  if (!Number.isFinite(timeout) || timeout < 0) {
    throw new HvelvConfigurationError(
      "Hvelv: timeout must be a non-negative number.",
    );
  }
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  if (!Number.isInteger(maxRetries) || maxRetries < 0) {
    throw new HvelvConfigurationError(
      "Hvelv: maxRetries must be a non-negative integer.",
    );
  }
  const retryBaseDelay = options.retryBaseDelay ?? DEFAULT_RETRY_BASE_DELAY;
  const maxRetryDelay = options.maxRetryDelay ?? DEFAULT_MAX_RETRY_DELAY;
  if (
    !Number.isFinite(retryBaseDelay) ||
    !Number.isFinite(maxRetryDelay) ||
    retryBaseDelay < 0 ||
    maxRetryDelay < 0
  ) {
    throw new HvelvConfigurationError(
      "Hvelv: retry delays must be non-negative numbers.",
    );
  }
  return {
    apiKey,
    baseUrl,
    apiVersion: options.apiVersion ?? null,
    timeout,
    maxRetries,
    retryBaseDelay,
    maxRetryDelay,
    fetch: fetchImpl,
    headers: options.headers,
    hooks: options.hooks,
  };
}

function transportError(
  cause: unknown,
  timedOut: boolean,
  signal: AbortSignal | undefined,
): HvelvError {
  if (signal?.aborted) return abortError(signal);
  if (timedOut) {
    return new HvelvTimeoutError("Hvelv request timed out.", { cause });
  }
  if (cause instanceof HvelvError) return cause;
  return new HvelvConnectionError("Hvelv request failed to reach the API.", {
    cause,
  });
}

function isFieldIssue(value: unknown): value is HvelvFieldIssue {
  if (!value || typeof value !== "object") return false;
  const issue = value as Record<string, unknown>;
  return (
    typeof issue["path"] === "string" &&
    typeof issue["code"] === "string" &&
    typeof issue["message"] === "string"
  );
}

async function cancelBody(response: Response): Promise<void> {
  if (!response.body || response.bodyUsed) return;
  await response.body.cancel().catch(() => {});
}

async function responseError(response: Response): Promise<HvelvError> {
  const status = response.status;
  const retryAfter = retryAfterMs(response.headers);
  const text = await response.text().catch(() => "");
  let body: unknown = text;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  const envelope =
    body && typeof body === "object" && "error" in body
      ? (body as { error?: unknown }).error
      : undefined;
  const record =
    envelope && typeof envelope === "object"
      ? (envelope as Record<string, unknown>)
      : undefined;
  const code =
    typeof record?.["code"] === "string" ? record["code"] : undefined;
  const message =
    typeof record?.["message"] === "string" ? record["message"] : undefined;
  const bodyRequestId =
    typeof record?.["requestId"] === "string" ? record["requestId"] : undefined;
  const requestId =
    response.headers.get("x-request-id") ?? bodyRequestId ?? undefined;
  const details = Array.isArray(record?.["details"])
    ? record["details"].filter(isFieldIssue)
    : undefined;
  const retryable =
    RETRYABLE_STATUSES.has(status) || code === "idempotency_key_conflict";
  const finalMessage =
    message ??
    (status === 429
      ? "Hvelv rate limit exceeded."
      : `Hvelv API request failed with status ${status}.`);
  const options = {
    status,
    code,
    requestId,
    details,
    body,
    headers: response.headers,
    retryable,
    retryAfter,
  };
  if (status === 304) return new HvelvNotModifiedError(finalMessage, options);
  if (status === 401) {
    return new HvelvAuthenticationError(finalMessage, options);
  }
  if (status === 403) {
    return code === "exceeded_limit"
      ? new HvelvPlanLimitError(finalMessage, options)
      : new HvelvPermissionError(finalMessage, options);
  }
  if (status === 404) return new HvelvNotFoundError(finalMessage, options);
  if (status === 409) return new HvelvConflictError(finalMessage, options);
  if (status === 412) {
    return new HvelvPreconditionFailedError(finalMessage, options);
  }
  if (status === 422) return new HvelvValidationError(finalMessage, options);
  if (status === 429) return new HvelvRateLimitError(finalMessage, options);
  if (status >= 500) return new HvelvServerError(finalMessage, options);
  return new HvelvError(finalMessage, options);
}

function appendQuery(
  search: URLSearchParams,
  key: string,
  value: unknown,
): void {
  if (value === undefined || value === null) return;
  if (Array.isArray(value)) {
    for (const item of value) appendQuery(search, key, item);
    return;
  }
  if (value instanceof Date) {
    search.append(key, value.toISOString());
    return;
  }
  if (typeof value === "object") {
    search.append(key, JSON.stringify(value));
    return;
  }
  if (typeof value === "function" || typeof value === "symbol") {
    search.append(key, value.toString());
    return;
  }
  if (typeof value === "string") {
    search.append(key, value);
    return;
  }
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    search.append(key, String(value));
    return;
  }
}

function randomIdempotencyKey(): string {
  return globalThis.crypto.randomUUID();
}

interface SerializedBody {
  body: RequestInit["body"];
  contentType: string | undefined;
}

function serializeBody(value: unknown): SerializedBody {
  if (value === undefined) return { body: undefined, contentType: undefined };
  if (typeof value === "string") return { body: value, contentType: undefined };
  const tag = Object.prototype.toString.call(value);
  if (tag === "[object URLSearchParams]") {
    return { body: value as URLSearchParams, contentType: undefined };
  }
  if (tag === "[object Blob]") {
    return { body: value as Blob, contentType: undefined };
  }
  if (tag === "[object FormData]") {
    return { body: value as FormData, contentType: undefined };
  }
  if (tag === "[object ArrayBuffer]") {
    return { body: value as ArrayBuffer, contentType: undefined };
  }
  if (ArrayBuffer.isView(value)) {
    return {
      body: toRequestBody(value),
      contentType: undefined,
    };
  }
  if (tag === "[object ReadableStream]") {
    throw new HvelvConfigurationError(
      "Hvelv: ReadableStream bodies are not supported; pass bytes, FormData, or a string.",
    );
  }
  return { body: JSON.stringify(value), contentType: "application/json" };
}

export class HttpTransport implements RequestExecutor {
  private readonly options: ResolvedOptions;

  constructor(options: HvelvClientOptions) {
    this.options = resolveOptions(options);
  }

  async request<T>(input: RequestInput): Promise<UnwrapEnvelope<T>> {
    const handle = await this.execute(input);
    try {
      return await this.readBody<T>(
        handle.response,
        input.responseType ?? "auto",
      );
    } catch (cause) {
      throw transportError(cause, handle.timedOut(), input.signal);
    } finally {
      handle.release();
    }
  }

  requestBytes(input: RequestInput): Promise<Uint8Array> {
    return this.request<Uint8Array>({ ...input, responseType: "bytes" });
  }

  async requestPage<Page extends CursorPageResponse<Item>, Item>(
    input: RequestInput,
    fetchPage: PageFetcher<Item, Page>,
  ): Promise<CursorPage<Item, Page>> {
    const page = (await this.request<Page>(input)) as Page;
    return new CursorPage(page, fetchPage);
  }

  async requestRaw(input: RawRequestInput): Promise<Response> {
    const handle = await this.execute(input, input.throwOnError !== true);
    const response = handle.response;
    if (!response.body) {
      handle.release();
      return response;
    }
    const reader = response.body.getReader();
    let controllerRef: ReadableStreamDefaultController<Uint8Array> | undefined;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      handle.signal.removeEventListener("abort", onAbort);
      handle.release();
    };
    const onAbort = () => {
      reader.cancel().catch(() => {});
      controllerRef?.error(abortError(handle.signal));
      release();
    };
    handle.releaseTimeout();
    handle.signal.addEventListener("abort", onAbort, { once: true });
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controllerRef = controller;
      },
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) {
            release();
            controller.close();
            return;
          }
          controller.enqueue(value);
        } catch (cause) {
          release();
          controller.error(cause);
        }
      },
      async cancel(reason) {
        release();
        await reader.cancel(reason);
      },
    });
    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");
    const wrapped = new Response(stream, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
    for (const key of ["url", "redirected", "type"] as const) {
      try {
        Object.defineProperty(wrapped, key, {
          value: response[key],
          enumerable: true,
        });
      } catch {
        // Older runtimes may not allow shadowing Response metadata.
      }
    }
    return wrapped;
  }

  private buildUrl(input: RequestInput): URL {
    const path = input.path.replace(/\{([^}]+)\}/g, (_match, name: string) => {
      const value = input.pathParams?.[name];
      if (value === undefined || value === null) {
        throw new HvelvConfigurationError(
          `Hvelv: missing path parameter ${JSON.stringify(name)}.`,
        );
      }
      const text = String(value);
      if (text === "." || text === "..") {
        throw new HvelvConfigurationError(
          `Hvelv: invalid path parameter ${JSON.stringify(name)}.`,
        );
      }
      return encodeURIComponent(text);
    });
    const url = new URL(
      `${this.options.baseUrl}${path.startsWith("/") ? path : `/${path}`}`,
    );
    const basePath = new URL(this.options.baseUrl).pathname.replace(/\/+$/, "");
    const placeholder = path.indexOf("{");
    const literalPath = placeholder < 0 ? path : path.slice(0, placeholder);
    const expectedPrefix = `${basePath}${literalPath.startsWith("/") ? literalPath : `/${literalPath}`}`;
    if (!url.pathname.startsWith(expectedPrefix)) {
      throw new HvelvConfigurationError(
        "Hvelv: path parameter escaped the requested endpoint.",
      );
    }
    for (const [key, value] of Object.entries(
      (input.query ?? {}) as Record<string, unknown>,
    )) {
      appendQuery(url.searchParams, key, value);
    }
    return url;
  }

  private buildHeaders(input: RequestInput): Headers {
    const headers = new Headers(this.options.headers);
    if (input.headers) {
      new Headers(input.headers).forEach((value, key) =>
        headers.set(key, value),
      );
    }
    if (!headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${this.options.apiKey}`);
    }
    if (!headers.has("Accept")) headers.set("Accept", "application/json");
    if (!headers.has("X-Hvelv-Client")) {
      headers.set("X-Hvelv-Client", `hvelv-sdk-typescript/${SDK_VERSION}`);
    }
    if (input.hvelvVersion === null) {
      headers.delete("Hvelv-Version");
    } else if (input.hvelvVersion !== undefined) {
      headers.set("Hvelv-Version", input.hvelvVersion);
    } else if (this.options.apiVersion && !headers.has("Hvelv-Version")) {
      headers.set("Hvelv-Version", this.options.apiVersion);
    }
    if (input.ifMatch) headers.set("If-Match", input.ifMatch);
    if (input.ifNoneMatch) headers.set("If-None-Match", input.ifNoneMatch);
    if (input.idempotencyKey === false) {
      headers.delete("Idempotency-Key");
    } else if (input.idempotencyKey !== undefined) {
      headers.set("Idempotency-Key", input.idempotencyKey);
    } else if (
      MUTATING_METHODS.has(input.method) &&
      !headers.has("Idempotency-Key")
    ) {
      headers.set("Idempotency-Key", randomIdempotencyKey());
    }
    return headers;
  }

  private async execute(
    input: RequestInput,
    returnHttpErrors = false,
  ): Promise<ResponseHandle> {
    const url = this.buildUrl(input);
    const headers = this.buildHeaders(input);
    const hasIdempotencyKey = headers.has("Idempotency-Key");
    const serializedBody = serializeBody(input.body);
    if (serializedBody.contentType && !headers.has("Content-Type")) {
      headers.set("Content-Type", serializedBody.contentType);
    }
    const maxRetries = input.maxRetries ?? this.options.maxRetries;
    if (!Number.isInteger(maxRetries) || maxRetries < 0) {
      throw new HvelvConfigurationError(
        "Hvelv: maxRetries must be a non-negative integer.",
      );
    }
    const timeout = input.timeout ?? this.options.timeout;
    if (!Number.isFinite(timeout) || timeout < 0) {
      throw new HvelvConfigurationError(
        "Hvelv: timeout must be a non-negative number.",
      );
    }
    let attempt = 0;
    for (;;) {
      this.options.hooks?.onRequest?.({
        method: input.method,
        url: url.toString(),
        attempt,
      });
      const timeoutSignal = createTimeoutSignal(input.signal, timeout);
      let response: Response;
      try {
        const init: RequestInit = {
          method: input.method,
          headers,
          signal: timeoutSignal.signal,
        };
        if (serializedBody.body !== undefined) {
          init.body = serializedBody.body;
        }
        response = await this.options.fetch(url, init);
      } catch (cause) {
        timeoutSignal.cleanup();
        const error = transportError(
          cause,
          timeoutSignal.timedOut(),
          input.signal,
        );
        if (
          !this.shouldRetry(
            error,
            input.method,
            hasIdempotencyKey,
            attempt,
            maxRetries,
          )
        ) {
          throw error;
        }
        const delayMs = this.retryDelay(error, attempt);
        this.emitRetry(attempt, delayMs, error);
        await sleep(delayMs, input.signal);
        attempt += 1;
        continue;
      }
      const handle: ResponseHandle = {
        response,
        release: () => timeoutSignal.cleanup(),
        releaseTimeout: () => timeoutSignal.clearTimer(),
        timedOut: () => timeoutSignal.timedOut(),
        signal: timeoutSignal.signal,
      };
      const requestId = response.headers.get("x-request-id") ?? undefined;
      try {
        this.options.hooks?.onResponse?.({
          method: input.method,
          url: url.toString(),
          status: response.status,
          attempt,
          headers: response.headers,
          ...(requestId === undefined ? {} : { requestId }),
        });
      } catch (cause) {
        await cancelBody(response);
        handle.release();
        throw cause;
      }
      if (response.ok) return handle;
      const error = await responseError(
        returnHttpErrors ? response.clone() : response,
      );
      if (
        !this.shouldRetry(
          error,
          input.method,
          hasIdempotencyKey,
          attempt,
          maxRetries,
        )
      ) {
        if (returnHttpErrors) return handle;
        handle.release();
        throw error;
      }
      await cancelBody(response);
      handle.release();
      const delayMs = this.retryDelay(error, attempt);
      this.emitRetry(attempt, delayMs, error);
      await sleep(delayMs, input.signal);
      attempt += 1;
    }
  }

  private shouldRetry(
    error: HvelvError,
    method: HttpMethod,
    hasIdempotencyKey: boolean,
    attempt: number,
    maxRetries: number,
  ): boolean {
    if (attempt >= maxRetries || !error.retryable) return false;
    if (
      MUTATING_METHODS.has(method) &&
      !RETRYABLE_METHODS.has(method) &&
      !hasIdempotencyKey
    ) {
      return false;
    }
    if (
      error.retryAfter !== undefined &&
      error.retryAfter > this.options.maxRetryDelay
    ) {
      return false;
    }
    return true;
  }

  private retryDelay(error: HvelvError, attempt: number): number {
    if (error.retryAfter !== undefined) return error.retryAfter;
    return backoffDelay(
      attempt,
      this.options.retryBaseDelay,
      this.options.maxRetryDelay,
    );
  }

  private emitRetry(attempt: number, delayMs: number, error: HvelvError): void {
    this.options.hooks?.onRetry?.({ attempt, delayMs, error });
  }

  private async readBody<T>(
    response: Response,
    responseType: ResponseType,
  ): Promise<UnwrapEnvelope<T>> {
    if (responseType === "bytes") {
      return new Uint8Array(await response.arrayBuffer()) as UnwrapEnvelope<T>;
    }
    if (responseType === "text") {
      return (await response.text()) as UnwrapEnvelope<T>;
    }
    if (response.status === 204 || response.status === 205) {
      return undefined as UnwrapEnvelope<T>;
    }
    const contentType =
      response.headers.get("content-type")?.toLowerCase() ?? "";
    if (responseType === "json" || contentType.includes("json")) {
      const text = await response.text();
      if (!text) return undefined as UnwrapEnvelope<T>;
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch (cause) {
        throw new HvelvError("Expected a JSON response from the Hvelv API.", {
          status: response.status,
          body: text,
          cause,
        });
      }
      return unwrapEnvelope(parsed) as UnwrapEnvelope<T>;
    }
    if (contentType.startsWith("text/")) {
      return (await response.text()) as UnwrapEnvelope<T>;
    }
    return new Uint8Array(await response.arrayBuffer()) as UnwrapEnvelope<T>;
  }
}
