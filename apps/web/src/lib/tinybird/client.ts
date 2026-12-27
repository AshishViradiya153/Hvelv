import { z } from "zod";

import { sleep } from "@hvelv/shared/lib/abort";

import { env } from "@/lib/env";
import { valueToText } from "@/lib/utils/text/format";
import { firstZodMessage } from "@/lib/validation/zodUserErrors";

// Wall-clock budget for one pipe call, across all attempts.
const QUERY_TIMEOUT_MS = 15_000;
const QUERY_MAX_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 150;
const RETRY_MAX_DELAY_MS = 2_000;

// Ingest runs in `waitUntil`, so waiting for queryability is free.
const INGEST_WAIT = true;

const INGEST_TIMEOUT_MS = 20_000;
const INGEST_MAX_ATTEMPTS = 3;
const INGEST_CHUNK_SIZE = 500;
const isRetryableIngestStatus = (status: number): boolean => status === 429;
const isRetryableAuditStatus = (status: number): boolean =>
  status === 429 || status >= 500;

const pipeResponseSchema = z.object({
  data: z.array(z.unknown()),
  meta: z
    .array(z.object({ name: z.string(), type: z.string() }))
    .optional()
    .default([]),
  rows: z.number().optional(),
  rows_before_limit_at_least: z.number().optional(),
  statistics: z
    .object({
      elapsed: z.number().optional(),
      rows_read: z.number().optional(),
      bytes_read: z.number().optional(),
    })
    .optional(),
});

const ingestResponseSchema = z.object({
  successful_rows: z.number(),
  quarantined_rows: z.number(),
});

export type TinybirdStats = {
  elapsed?: number | undefined;
  rowsRead?: number | undefined;
  bytesRead?: number | undefined;
};

export type TinybirdQuery<T> = {
  data: T[];
  rows?: number | undefined;
  truncated?: boolean | undefined;
  stats: TinybirdStats;
};

type TinybirdIngestOutcome = {
  successfulRows: number;
  quarantinedRows: number;
};

type ErrorKind = "config" | "query" | "ingest";

class TinybirdError extends Error {
  readonly kind: ErrorKind;
  readonly status?: number | undefined;
  readonly attempts?: number | undefined;
  readonly target?: string | undefined;
  /** Chunks already committed when a chunked ingest failed; retry from here. */
  readonly committedChunkCount?: number | undefined;

  constructor(
    kind: ErrorKind,
    message: string,
    context: {
      status?: number | undefined;
      attempts?: number | undefined;
      target?: string | undefined;
      committedChunkCount?: number | undefined;
      cause?: unknown;
    } = {},
  ) {
    super(
      message,
      context.cause === undefined ? undefined : { cause: context.cause },
    );
    this.name = "TinybirdError";
    this.kind = kind;
    this.status = context.status;
    this.attempts = context.attempts;
    this.target = context.target;
    this.committedChunkCount = context.committedChunkCount;
  }
}

const isAbort = (error: unknown): boolean =>
  error instanceof Error &&
  (error.name === "AbortError" || error.name === "TimeoutError");

const isRetryableStatus = (status: number): boolean =>
  status === 429 || status >= 500;

function backoffDelay(attempt: number): number {
  const exponential = RETRY_BASE_DELAY_MS * 2 ** attempt;
  const jittered = exponential / 2 + Math.random() * (exponential / 2);
  return Math.min(jittered, RETRY_MAX_DELAY_MS);
}

async function readErrorBody(response: Response): Promise<string> {
  const text = await response.text().catch(() => "");
  if (!text) return response.statusText;
  try {
    const { error } = JSON.parse(text) as { error?: unknown };
    if (typeof error === "string") return error;
  } catch {
    // Plain-text body; fall through to a truncated copy.
  }
  return text.slice(0, 500);
}

/** Arrays serialise to CSV for `Array(param, 'Type')`; blanks are dropped so
 *  one empty entry cannot widen an `IN` list into a match-all. */
function buildQueryString(params: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      const values = value
        .filter((item) => item !== undefined && item !== null && item !== "")
        .map((item) => String(item));
      if (values.length === 0) continue;
      search.set(key, values.join(","));
      continue;
    }
    // Empty dataroomId is meaningful (org-scoped audit rows) and the audit
    // pipes require the param present; other empty params stay dropped.
    if (value === "" && key !== "dataroomId") continue;
    search.set(key, valueToText(value));
  }
  return search.toString();
}

type TinybirdConnection = {
  baseUrl: string;
  ingestToken: string | null;
  readToken: string | null;
};

let warnedDisabled = false;

/** Both tokens blank = analytics intentionally OFF (queries empty, ingests discarded, flow never breaks).
 * Exactly one token set = deployment mistake: fail fast. Resolved per call so rotations take effect. */
function warnAnalyticsDisabledOnce(): void {
  if (warnedDisabled) return;
  warnedDisabled = true;
  console.warn(
    "[tinybird] Analytics disabled: TINYBIRD_INGEST_TOKEN and TINYBIRD_READ_TOKEN are not set. " +
      "Queries return empty and events are discarded. Set both tokens (and TINYBIRD_API_URL) to enable analytics.",
  );
}

function resolveConfig(): TinybirdConnection {
  const baseUrl = env.TINYBIRD_API_URL || null;
  const ingestToken = env.TINYBIRD_INGEST_TOKEN || null;
  const readToken = env.TINYBIRD_READ_TOKEN || null;

  if (!ingestToken && !readToken) {
    warnAnalyticsDisabledOnce();
    return {
      baseUrl: baseUrl ?? "https://api.tinybird.co",
      ingestToken: null,
      readToken: null,
    };
  }
  if (!baseUrl || !ingestToken || !readToken) {
    throw new TinybirdError(
      "config",
      "Tinybird is half-configured: set TINYBIRD_API_URL, TINYBIRD_INGEST_TOKEN and TINYBIRD_READ_TOKEN together.",
    );
  }
  return { baseUrl, ingestToken, readToken };
}

type RequestOptions = {
  attempts: number;
  /** Wall-clock budget across all attempts, not per attempt. */
  timeoutMs: number;
  target: string;
  kind: Extract<ErrorKind, "query" | "ingest">;
  retryableStatus: (status: number) => boolean;
  retryNetworkErrors: boolean;
};

class TinybirdTransport {
  private async request(
    url: URL,
    init: RequestInit,
    options: RequestOptions,
  ): Promise<unknown> {
    const {
      attempts,
      timeoutMs,
      target,
      kind,
      retryableStatus,
      retryNetworkErrors,
    } = options;
    const deadline = Date.now() + timeoutMs;
    let lastError: TinybirdError | null = null;

    for (let attempt = 0; attempt < attempts; attempt++) {
      const budget = deadline - Date.now();
      if (budget <= 0) break;

      try {
        const response = await fetch(url, {
          ...init,
          signal: AbortSignal.timeout(budget),
          cache: "no-store",
        });

        if (response.ok) return await response.json();

        if (response.status === 401 || response.status === 403) {
          throw new TinybirdError(
            kind,
            `Tinybird rejected the ${target} credentials (HTTP ${response.status}): ${await readErrorBody(response)}`,
            { status: response.status, target, attempts: attempt + 1 },
          );
        }

        lastError = new TinybirdError(
          kind,
          `Tinybird ${target} failed (HTTP ${response.status}): ${await readErrorBody(response)}`,
          { status: response.status, target },
        );

        if (!retryableStatus(response.status)) throw lastError;
      } catch (error) {
        if (error instanceof TinybirdError) {
          if (!retryableStatus(error.status ?? 0)) throw error;
          lastError = error;
        } else if (error instanceof SyntaxError) {
          // 200 with malformed JSON: retrying replays the same body.
          throw new TinybirdError(
            kind,
            `Tinybird ${target} returned malformed JSON.`,
            { target, attempts: attempt + 1, cause: error },
          );
        } else if (isAbort(error)) {
          // Not retried: a second attempt would only double the cost.
          throw new TinybirdError(
            kind,
            `Tinybird ${target} timed out after ${timeoutMs}ms.`,
            { target, attempts: attempt + 1, cause: error },
          );
        } else {
          lastError = new TinybirdError(
            kind,
            `Tinybird ${target} request failed: ${
              error instanceof Error ? error.message : String(error)
            }`,
            { target, cause: error, attempts: attempt + 1 },
          );
          if (!retryNetworkErrors) throw lastError;
        }
      }

      const backoff = backoffDelay(attempt);
      if (attempt < attempts - 1 && Date.now() + backoff < deadline) {
        await sleep(backoff);
      }
    }

    throw new TinybirdError(
      kind,
      (lastError?.message ?? `Tinybird ${target} failed.`) +
        (attempts > 1 ? ` (after ${attempts} attempts)` : ""),
      { target, attempts, status: lastError?.status, cause: lastError },
    );
  }

  async query<TSchema extends z.ZodType>(
    pipe: string,
    parameters: Record<string, unknown> | undefined,
    dataSchema: TSchema,
  ): Promise<TinybirdQuery<z.output<TSchema>>> {
    const { baseUrl, readToken: token } = resolveConfig();
    if (!token) {
      return { data: [], stats: {} };
    }

    const url = new URL(`/v0/pipes/${pipe}.json`, baseUrl);
    if (parameters) url.search = buildQueryString(parameters);

    const body = await this.request(
      url,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      },
      {
        attempts: QUERY_MAX_ATTEMPTS,
        timeoutMs: QUERY_TIMEOUT_MS,
        target: `pipe ${pipe}`,
        kind: "query",
        retryableStatus: isRetryableStatus,
        retryNetworkErrors: true,
      },
    );

    const envelope = pipeResponseSchema.safeParse(body);
    if (!envelope.success) {
      throw new TinybirdError(
        "query",
        `Tinybird pipe ${pipe} returned an unreadable envelope: ${envelope.error.message}`,
        { target: pipe },
      );
    }

    const rows = envelope.data.data;
    const parsed = z.array(dataSchema).safeParse(rows);
    if (!parsed.success) {
      throw new TinybirdError(
        "query",
        `Tinybird pipe ${pipe} returned rows that do not match the declared schema: ${firstZodMessage(parsed.error)}`,
        { target: pipe },
      );
    }

    const statistics = envelope.data.statistics;
    return {
      data: parsed.data,
      rows: envelope.data.rows,
      // Set for any LIMIT; only a larger value means rows were cut.
      truncated:
        (envelope.data.rows_before_limit_at_least ?? 0) > parsed.data.length,
      stats: {
        elapsed: statistics?.elapsed,
        rowsRead: statistics?.rows_read,
        bytesRead: statistics?.bytes_read,
      },
    };
  }

  async ingest(
    datasource: string,
    rows: readonly unknown[],
    wait: boolean,
    retryTransient: boolean = false,
  ): Promise<TinybirdIngestOutcome> {
    const { baseUrl, ingestToken: token } = resolveConfig();
    if (!token) {
      return { successfulRows: rows.length, quarantinedRows: 0 };
    }
    // Chunk large batches: one unbounded NDJSON body (bulk audit rows can
    // be 300k chars each) risks memory/timeout blowups in a single POST.
    if (rows.length > INGEST_CHUNK_SIZE) {
      let successfulRows = 0;
      let quarantinedRows = 0;
      for (let i = 0; i < rows.length; i += INGEST_CHUNK_SIZE) {
        try {
          const outcome = await this.ingest(
            datasource,
            rows.slice(i, i + INGEST_CHUNK_SIZE),
            wait,
            retryTransient,
          );
          successfulRows += outcome.successfulRows;
          quarantinedRows += outcome.quarantinedRows;
        } catch (error) {
          const committedChunkCount = i / INGEST_CHUNK_SIZE;
          // Nothing committed: preserve the original first-chunk error.
          if (committedChunkCount === 0) throw error;
          // Earlier chunks are durable; a full re-send would duplicate them
          // on datasources without stable ids, so point the retry at `i`.
          throw new TinybirdError(
            "ingest",
            `Tinybird ingest to ${datasource} failed after ${committedChunkCount} of ${Math.ceil(rows.length / INGEST_CHUNK_SIZE)} chunks were committed; retry from row ${i}.`,
            {
              target: datasource,
              committedChunkCount,
              status: error instanceof TinybirdError ? error.status : undefined,
              cause: error,
            },
          );
        }
      }
      return { successfulRows, quarantinedRows };
    }

    const url = new URL("/v0/events", baseUrl);
    url.searchParams.set("name", datasource);
    if (wait) url.searchParams.set("wait", "true");

    const body = await this.request(
      url,
      {
        method: "POST",
        body: rows.map((row) => JSON.stringify(row)).join("\n"),
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      },
      {
        attempts: INGEST_MAX_ATTEMPTS,
        timeoutMs: INGEST_TIMEOUT_MS,
        target: `datasource ${datasource}`,
        kind: "ingest",
        retryableStatus: retryTransient
          ? isRetryableAuditStatus
          : isRetryableIngestStatus,
        retryNetworkErrors: retryTransient,
      },
    );

    const parsed = ingestResponseSchema.safeParse(body);
    if (!parsed.success) {
      throw new TinybirdError(
        "ingest",
        `Tinybird ingest to ${datasource} returned an unreadable response.`,
        { target: datasource },
      );
    }

    // Quarantined rows are lost events: surface them as a failure.
    if (parsed.data.quarantined_rows > 0) {
      throw new TinybirdError(
        "ingest",
        `Tinybird quarantined ${parsed.data.quarantined_rows} of ${rows.length} rows sent to ${datasource}; inspect ${datasource}_quarantine.`,
        { target: datasource },
      );
    }

    return {
      successfulRows: parsed.data.successful_rows,
      quarantinedRows: 0,
    };
  }
}

class TinybirdClient {
  private readonly transport = new TinybirdTransport();

  buildPipe<TParameters extends z.ZodType, TData extends z.ZodType>(spec: {
    pipe: string;
    parameters: TParameters;
    data: TData;
  }): (params: z.input<TParameters>) => Promise<TinybirdQuery<z.output<TData>>>;

  buildPipe<TData extends z.ZodType>(spec: {
    pipe: string;
    data: TData;
  }): () => Promise<TinybirdQuery<z.output<TData>>>;

  buildPipe<TParameters extends z.ZodType, TData extends z.ZodType>(spec: {
    pipe: string;
    parameters?: TParameters | undefined;
    data: TData;
  }): (
    params?: z.input<TParameters>,
  ) => Promise<TinybirdQuery<z.output<TData>>> {
    return async (params) => {
      let validated: unknown;
      if (spec.parameters) {
        const result = spec.parameters.safeParse(params ?? {});
        if (!result.success) {
          throw new TinybirdError(
            "query",
            `Invalid parameters for Tinybird pipe ${spec.pipe}: ${firstZodMessage(result.error)}`,
            { target: spec.pipe },
          );
        }
        validated = result.data;
      }
      return this.transport.query(
        spec.pipe,
        validated as Record<string, unknown> | undefined,
        spec.data,
      );
    };
  }

  buildIngestEndpoint<TSchema extends z.ZodType>(spec: {
    datasource: string;
    event: TSchema;
    wait?: boolean | undefined;
    /** Only enable when rows have stable ids and every read dedupes by id. */
    retryTransient?: boolean | undefined;
  }): (
    events: z.input<TSchema> | z.input<TSchema>[],
  ) => Promise<TinybirdIngestOutcome> {
    return async (events) => {
      const batch = Array.isArray(events) ? events : [events];
      if (batch.length === 0) {
        return { successfulRows: 0, quarantinedRows: 0 };
      }
      const result = spec.event.array().safeParse(batch);
      if (!result.success) {
        throw new TinybirdError(
          "ingest",
          `Invalid event payload for Tinybird datasource ${spec.datasource}: ${firstZodMessage(result.error)}`,
          { target: spec.datasource },
        );
      }
      return this.transport.ingest(
        spec.datasource,
        result.data,
        spec.wait ?? INGEST_WAIT,
        spec.retryTransient ?? false,
      );
    };
  }
}

export const tinybird = new TinybirdClient();

/** Ingest-side check: false only when both tokens are blank. */
export function isTinybirdAnalyticsEnabled(): boolean {
  return resolveConfig().ingestToken !== null;
}
