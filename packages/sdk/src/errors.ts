import type { components } from "./generated/schema.js";

export type HvelvErrorCode = components["schemas"]["Error"]["error"]["code"];

export type HvelvFieldIssue = NonNullable<
  components["schemas"]["Error"]["error"]["details"]
>[number];

export interface HvelvErrorOptions {
  status?: number | undefined;
  code?: HvelvErrorCode | undefined;
  requestId?: string | undefined;
  details?: HvelvFieldIssue[] | undefined;
  body?: unknown;
  headers?: Headers | undefined;
  retryable?: boolean | undefined;
  retryAfter?: number | undefined;
  cause?: unknown;
}

/** Base class for every failure raised by the SDK. */
export class HvelvError extends Error {
  readonly status: number | undefined;
  readonly code: HvelvErrorCode | undefined;
  readonly requestId: string | undefined;
  readonly details: HvelvFieldIssue[] | undefined;
  readonly body: unknown;
  readonly headers: Headers | undefined;
  readonly retryable: boolean;
  readonly retryAfter: number | undefined;

  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(
      message,
      options.cause === undefined ? undefined : { cause: options.cause },
    );
    this.name = "HvelvError";
    this.status = options.status;
    this.code = options.code;
    this.requestId = options.requestId;
    this.details = options.details;
    this.body = options.body;
    this.headers = options.headers;
    this.retryable = options.retryable ?? false;
    this.retryAfter = options.retryAfter;
  }
}

export class HvelvConfigurationError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, options);
    this.name = "HvelvConfigurationError";
  }
}

export class HvelvAuthenticationError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, options);
    this.name = "HvelvAuthenticationError";
  }
}

export class HvelvPermissionError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, options);
    this.name = "HvelvPermissionError";
  }
}

export class HvelvPlanLimitError extends HvelvPermissionError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, options);
    this.name = "HvelvPlanLimitError";
  }
}

export class HvelvNotFoundError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, options);
    this.name = "HvelvNotFoundError";
  }
}

export class HvelvConflictError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, options);
    this.name = "HvelvConflictError";
  }
}

export class HvelvPreconditionFailedError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, options);
    this.name = "HvelvPreconditionFailedError";
  }
}

export class HvelvValidationError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, options);
    this.name = "HvelvValidationError";
  }
}

export class HvelvRateLimitError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, options);
    this.name = "HvelvRateLimitError";
  }
}

export class HvelvServerError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, options);
    this.name = "HvelvServerError";
  }
}

export class HvelvNotModifiedError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, options);
    this.name = "HvelvNotModifiedError";
  }
}

export class HvelvConnectionError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, { ...options, retryable: true });
    this.name = "HvelvConnectionError";
  }
}

export class HvelvTimeoutError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, { ...options, retryable: true });
    this.name = "HvelvTimeoutError";
  }
}

export class HvelvAbortError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, { ...options, retryable: false });
    this.name = "AbortError";
  }
}

export class HvelvUploadError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, options);
    this.name = "HvelvUploadError";
  }
}

export class HvelvWebhookError extends HvelvError {
  constructor(message: string, options: HvelvErrorOptions = {}) {
    super(message, options);
    this.name = "HvelvWebhookError";
  }
}
