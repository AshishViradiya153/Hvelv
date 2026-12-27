import {
  billingCodeStatus,
  errorCodeHttpStatus,
} from "@hvelv/shared/api/error-catalog";

export type ClientErrorShape = {
  message: string;
  code?: string | undefined;
  status?: number | undefined;
  raw?: unknown;
};

/** The status travels with the error so retries can tell a permanent 404 from a transient 503. */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code?: string | undefined;
  readonly info?: unknown;

  constructor({
    message,
    status,
    code,
    info,
  }: {
    message: string;
    status: number;
    code?: string | undefined;
    info?: unknown;
  }) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.info = info;
  }
}

type ActionLike = {
  success?: boolean | undefined;
  error?: string | undefined;
  code?: string | undefined;
  data?: unknown;
};

type RestBody = {
  error?:
    | { code?: string | undefined; message?: string | undefined }
    | null
    | undefined;
  message?: string | undefined;
  code?: string | undefined;
};

const DEFAULT_ERROR_MESSAGE = "An error occurred while fetching the data.";

// Action-only codes outside the REST catalog; everything else derives
// from the shared catalog so action retry policy cannot drift from REST.
const ACTION_ONLY_STATUS: Record<string, number> = {
  internal_error: 500,
  validation_error: 400,
};

function actionCodeStatus(code: string | undefined): number {
  if (!code) return 400;
  const catalogued = errorCodeHttpStatus(code);
  if (catalogued !== undefined) return catalogued;
  if (code.startsWith("billing.")) {
    return billingCodeStatus(code);
  }
  return ACTION_ONLY_STATUS[code] ?? 400;
}

/** Map a server-action failure onto the status-aware retry policy. */
export function actionOutcomeError(failure: ClientErrorShape): ApiRequestError {
  return new ApiRequestError({
    message: failure.message,
    status: actionCodeStatus(failure.code),
    code: failure.code,
  });
}

export function readActionError(
  result: ActionLike | null | undefined,
): ClientErrorShape | null {
  if (!result || result.success) return null;
  return {
    message: result.error || "Something went wrong. Please try again.",
    code: result.code,
    raw: result,
  };
}

/** Our REST envelope `{ error: { code, message } }`; a bare `{ message, code }`
 * (better-auth and other third-party bodies) is read as a fallback. */
export function readRestErrorBody(
  body: unknown,
  status: number,
  fallback: string = DEFAULT_ERROR_MESSAGE,
): ClientErrorShape {
  const b = (body ?? {}) as RestBody;
  if (typeof b.error === "object" && b.error !== null) {
    return {
      message: b.error.message || fallback,
      code: b.error.code,
      status,
      raw: body,
    };
  }
  return {
    message: b.message || fallback,
    code: b.code,
    status,
    raw: body,
  };
}

/** Prefer the server's own message: it says what to do next. */
export function requestErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiRequestError && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

/** The only place a response becomes an error, so the status always survives; the body may be HTML. */
export async function toRequestError(
  response: Response,
  fallbackMessage?: string,
): Promise<ApiRequestError> {
  const body: unknown = await response.json().catch(() => ({}));
  const parsed = readRestErrorBody(body, response.status, fallbackMessage);
  return new ApiRequestError({
    message: parsed.message,
    status: response.status,
    code: parsed.code,
    info: body,
  });
}

/** The error's HTTP status, from `ApiRequestError` or any error that reports one. */
export function readErrorStatus(error: unknown): number | undefined {
  if (error instanceof ApiRequestError) return error.status;
  if (typeof error !== "object" || error === null) return undefined;
  const status = (error as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
}

export function isAccessError(error: unknown): boolean {
  const status = readErrorStatus(error);
  return status === 401 || status === 403 || status === 404;
}

export { isAbortError } from "@hvelv/shared/lib/abort";
