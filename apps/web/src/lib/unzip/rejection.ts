import "server-only";

/** Human-readable message for an unknown thrown value. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Business rejection: fail the job, do not retry. */
export class UnzipRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnzipRejectedError";
  }
}

/** User/tooling cancellation observed by the extraction stream guards. */
export class UnzipCancelledError extends Error {
  constructor(message = "Extraction cancelled") {
    super(message);
    this.name = "UnzipCancelledError";
  }
}

/** A retried run owns the version now; this zombie must stop extracting
 * WITHOUT rolling back the adopting run's live job. */
export class UnzipSupersededError extends UnzipCancelledError {
  constructor() {
    super("Unzip superseded by a newer claimed run");
    this.name = "UnzipSupersededError";
  }
}
