import "server-only";

import { NextResponse } from "next/server";
import { ZodError } from "zod";

import {
  billingCodeStatus,
  ERROR_BASE_URI,
  errorCatalogEntry,
  errorCodeHttpStatus,
  errorCodeToHttpStatus,
  type ErrorCodes,
} from "@hvelv/shared/api/error-codes";

import {
  isInvalidUuidInput,
  isUniqueViolation,
  PG_DEADLOCK_DETECTED,
  PG_FOREIGN_KEY_VIOLATION,
  PG_INVALID_TEXT,
  PG_NOT_NULL_VIOLATION,
  PG_SERIALIZATION_FAILURE,
  PG_UNIQUE_VIOLATION,
  pgDriverMeta,
} from "@/lib/db/pgDriverError";
import { firstZodMessage } from "@/lib/validation/zodUserErrors";

/** Catalogue codes plus action-channel codes (billing.*, unpublished). */
export type ApiErrorCode = ErrorCodes | (string & {});

export { firstZodMessage } from "@/lib/validation/zodUserErrors";

export const DUPLICATE_NAME_MESSAGE =
  "A file with this name already exists. Rename the file and try again.";

/** One invalid input, addressable by a form: `tagIds.2`, `name`, or `""` for the body. */
type FieldIssue = { path: string; code: string; message: string };

export type ErrorBody = {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: FieldIssue[] | undefined;
    requestId?: string | undefined;
    /** RFC 9457 problem+json fields — additive; `code/message` remain canonical. */
    type?: string | undefined;
    title?: string | undefined;
    status?: number | undefined;
    detail?: string | undefined;
    instance?: string | undefined;
  };
};

/** Titles for codes intentionally absent from the public catalogue. */
const UNPUBLISHED_TITLES: Readonly<Partial<Record<string, string>>> = {
  image_timeout: "Image Timeout",
  image_fetch_failed: "Image Fetch Failed",
};

/** RFC 9457 `title` — catalogue first, then unpublished codes, then a guess. */
function titleFor(code: ApiErrorCode): string {
  return (
    errorCatalogEntry(code)?.title ??
    UNPUBLISHED_TITLES[code] ??
    code.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())
  );
}

/** Enrich both `code/message` and RFC 9457 fields (additive; nothing removed). */
function withRfc9457(
  error: ErrorBody["error"],
  status: number,
): ErrorBody["error"] {
  return {
    ...error,
    type: `${ERROR_BASE_URI}/${error.code}`,
    title: titleFor(error.code),
    status,
    detail: error.message,
    ...(error.requestId ? { instance: error.requestId } : {}),
  };
}

/** Enough for any real form; a hostile payload cannot grow the response. */
const MAX_FIELD_ISSUES = 20;

function fieldIssues(error: ZodError): FieldIssue[] {
  return error.issues
    .flatMap((issue): FieldIssue[] => {
      const path = issue.path.map(String).join(".");
      // A strict schema reports every unknown key in one issue; split it so
      // each key is addressable like any other invalid field.
      if (issue.code === "unrecognized_keys") {
        return issue.keys.map((key) => ({
          path: path ? `${path}.${key}` : key,
          code: issue.code,
          message: `Unknown field "${key}"`,
        }));
      }
      return [{ path, code: issue.code, message: issue.message }];
    })
    .slice(0, MAX_FIELD_ISSUES);
}

/** Context for 5xx error logs so failures are attributable to the org, user, and request. */
export type ApiErrorCaptureContext = {
  organizationId?: string | undefined;
  userId?: string | undefined;
  method?: string | undefined;
  url?: string | undefined;
  requestId?: string | undefined;
};

export class ApiError extends Error {
  public readonly code: ApiErrorCode;
  public readonly status?: number | undefined;
  public readonly headers?: Record<string, string> | undefined;
  public readonly details?: FieldIssue[] | undefined;

  constructor({
    code,
    message,
    status,
    headers,
    details,
  }: {
    code: ApiErrorCode;
    message: string;
    status?: number | undefined;
    headers?: Record<string, string> | undefined;
    details?: FieldIssue[] | undefined;
  }) {
    super(message);
    this.code = code;
    this.status = status;
    this.name = "ApiError";
    this.headers = headers;
    this.details = details;
  }
}

/** Resolution for both catalogue codes and explicit non-catalogue statuses. */
export function apiErrorStatus(error: ApiError): number {
  if (error.status !== undefined) return error.status;
  const catalogued = errorCodeHttpStatus(error.code);
  if (catalogued !== undefined) return catalogued;
  // billing.* codes originate on the action channel; on REST paths they
  // must still map to a real error status, never fall through to 200.
  if (error.code.startsWith("billing.")) {
    return billingCodeStatus(error.code);
  }
  return 500;
}

export class DuplicateNameError extends ApiError {
  constructor(message = DUPLICATE_NAME_MESSAGE) {
    super({ code: "conflict", message });
    this.name = "DuplicateNameError";
  }
}

/** A document insert lost a name race: the unique index or the name search. */
export function isDuplicateNameError(error: unknown): boolean {
  if (error instanceof DuplicateNameError) return true;
  if (isUniqueViolation(error)) return true;
  return pgDriverMeta(error).code === "duplicate_name";
}

/** ApiError keeps its message; anything else may carry internals, so it is logged and replaced. */
export function publicErrorMessage(
  error: unknown,
  fallback: string,
  logLabel: string,
): string {
  if (error instanceof ApiError) {
    if (apiErrorStatus(error) >= 500) {
      console.error(`[${logLabel}]`, error);
      return fallback;
    }
    return error.message;
  }
  console.error(`[${logLabel}]`, error);
  return fallback;
}

export function fromZodError(error: ZodError): ErrorBody {
  const details = fieldIssues(error);
  const [first] = details;
  return {
    error: {
      code: "unprocessable_entity",
      message:
        first?.code === "unrecognized_keys"
          ? first.message
          : firstZodMessage(error),
      details,
    },
  };
}

const PG_ERROR_CODE_TO_RESPONSE: Record<
  string,
  { code: ErrorCodes; status: number; message: string }
> = {
  P0001: {
    code: "exceeded_limit",
    status: errorCodeToHttpStatus.exceeded_limit,
    message: "Organization access is denied or seat limit reached.",
  },
  [PG_UNIQUE_VIOLATION]: {
    code: "conflict",
    status: errorCodeToHttpStatus.conflict,
    message: "A record with this information already exists.",
  },
  [PG_FOREIGN_KEY_VIOLATION]: {
    code: "bad_request",
    status: errorCodeToHttpStatus.bad_request,
    message: "The referenced record does not exist.",
  },
  [PG_NOT_NULL_VIOLATION]: {
    code: "bad_request",
    status: errorCodeToHttpStatus.bad_request,
    message: "A required field is missing.",
  },
  [PG_INVALID_TEXT]: {
    code: "bad_request",
    status: errorCodeToHttpStatus.bad_request,
    message: "The request could not be processed.",
  },
  // Lock-order races that survive canonical ordering: retryable, never 500.
  [PG_DEADLOCK_DETECTED]: {
    code: "conflict",
    status: errorCodeToHttpStatus.conflict,
    message: "This change conflicted with a concurrent update. Please retry.",
  },
  [PG_SERIALIZATION_FAILURE]: {
    code: "conflict",
    status: errorCodeToHttpStatus.conflict,
    message: "This change conflicted with a concurrent update. Please retry.",
  },
};

const INTERNAL_ERROR_MESSAGE =
  "An internal server error occurred. Please contact our support if the problem persists.";

function handleApiError(
  error: unknown,
  context: ApiErrorCaptureContext = {},
): ErrorBody & { status: number } {
  if (error instanceof ZodError) {
    return {
      ...fromZodError(error),
      status: errorCodeToHttpStatus.unprocessable_entity,
    };
  }

  if (error instanceof ApiError) {
    const status = apiErrorStatus(error);
    if (status >= 500) {
      console.error(`[api] ${error.code} (${status})`, {
        error,
        organizationId: context.organizationId,
        userId: context.userId,
        method: context.method,
        url: context.url,
        requestId: context.requestId,
      });
      // 5xx detail stays in the server log; clients get a stable, non-leaky body.
      return {
        error: {
          code: error.code,
          message: INTERNAL_ERROR_MESSAGE,
        },
        status,
      };
    }
    return {
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
      status,
    };
  }

  if (isInvalidUuidInput(error)) {
    return {
      error: {
        code: "not_found",
        message: "The requested resource was not found.",
      },
      status: errorCodeToHttpStatus.not_found,
    };
  }

  // Postgres / Drizzle driver errors (pg code may sit on `.cause`)
  const pgCode = pgDriverMeta(error).code;
  if (pgCode && PG_ERROR_CODE_TO_RESPONSE[pgCode]) {
    const mapping = PG_ERROR_CODE_TO_RESPONSE[pgCode];
    return {
      error: {
        code: mapping.code,
        message: mapping.message,
      },
      status: mapping.status,
    };
  }

  console.error("Unhandled API error:", error);
  // Unhandled errors are not user-facing, so we don't expose the actual error
  return {
    error: {
      code: "internal_server_error",
      message: INTERNAL_ERROR_MESSAGE,
    },
    status: 500,
  };
}

export function handleAndReturnError(
  err: unknown,
  headers?: Headers,
  context: ApiErrorCaptureContext = {},
): NextResponse<ErrorBody> {
  const { error: rawError, status } = handleApiError(err, context);
  const error = withRfc9457(
    context.requestId
      ? { ...rawError, requestId: context.requestId }
      : rawError,
    status,
  );
  const responseHeaders = headers ? new Headers(headers) : new Headers();
  if (context.requestId) responseHeaders.set("X-Request-Id", context.requestId);
  if (err instanceof ApiError && err.headers) {
    for (const [key, value] of Object.entries(err.headers)) {
      responseHeaders.set(key, value);
    }
  }
  return NextResponse.json<ErrorBody>(
    { error },
    {
      headers: responseHeaders,
      status,
    },
  );
}

type CreateErrorMessages = {
  conflict: string;
  invalidPlacement: string;
  failed: string;
};

/** Folders and sections share error codes; only the wording differs. */
function throwCreateError(
  error: string,
  messages: CreateErrorMessages,
  badRequest?: Record<string, string>,
): never {
  if (error === "parent_not_found") {
    throw new ApiError({
      code: "not_found",
      message: "Parent folder not found",
    });
  }
  if (error === "conflict") {
    throw new ApiError({ code: "conflict", message: messages.conflict });
  }
  if (error === "invalid_placement") {
    throw new ApiError({
      code: "bad_request",
      message: messages.invalidPlacement,
    });
  }
  const badRequestMessage = badRequest?.[error];
  if (badRequestMessage) {
    throw new ApiError({ code: "bad_request", message: badRequestMessage });
  }
  throw new ApiError({
    code: "internal_server_error",
    message: messages.failed,
  });
}

export function throwFolderCreateError(error: string): never {
  throwCreateError(error, {
    conflict: "A folder with this name already exists in this location",
    invalidPlacement:
      "into_section_id must be an active section sibling under the parent",
    failed: "Failed to create folder",
  });
}

export function throwSectionCreateError(error: string): never {
  throwCreateError(
    error,
    {
      conflict: "A section with this name already exists in this location",
      invalidPlacement:
        "Provide before_node_id or after_node_id, not both (or a valid sibling)",
      failed: "Failed to create section",
    },
    { dataroom_only: "Sections are only available in datarooms" },
  );
}
