export function errorChainMessages(error: unknown): string[] {
  const out: string[] = [];
  let cur: unknown = error;
  const seen = new Set<unknown>();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    if (cur instanceof Error) {
      out.push(cur.message);
      cur = cur.cause;
      continue;
    }
    if (typeof cur === "string") {
      out.push(cur);
    }
    break;
  }
  return out;
}

export function pgDriverMeta(error: unknown): {
  code?: string | undefined;
  constraint?: string | undefined;
} {
  let current: unknown = error;
  let code: string | undefined;
  let constraint: string | undefined;
  for (let i = 0; i < 6 && current && typeof current === "object"; i++) {
    const object = current as {
      code?: unknown;
      constraint?: unknown;
      cause?: unknown;
    };
    if (typeof object.code === "string" && !code) code = object.code;
    if (typeof object.constraint === "string" && !constraint) {
      constraint = object.constraint;
    }
    current = object.cause;
  }
  return { code, constraint };
}

export const PG_UNIQUE_VIOLATION = "23505";
export const PG_FOREIGN_KEY_VIOLATION = "23503";
export const PG_NOT_NULL_VIOLATION = "23502";
const PG_UNDEFINED_COLUMN = "42703";
export const PG_INVALID_TEXT = "22P02";
export const PG_DEADLOCK_DETECTED = "40P01";
export const PG_SERIALIZATION_FAILURE = "40001";

export function isUniqueViolation(error: unknown): boolean {
  return pgDriverMeta(error).code === PG_UNIQUE_VIOLATION;
}

/** A referenced row vanished mid-write. */
export function isForeignKeyViolation(error: unknown): boolean {
  return pgDriverMeta(error).code === PG_FOREIGN_KEY_VIOLATION;
}

export function isUndefinedColumn(error: unknown): boolean {
  return pgDriverMeta(error).code === PG_UNDEFINED_COLUMN;
}

const PG_LOCK_TIMEOUT = "55P03";

/** Advisory/row lock acquisition exceeded lock_timeout (concurrent writer). */
export function isLockTimeout(error: unknown): boolean {
  return pgDriverMeta(error).code === PG_LOCK_TIMEOUT;
}

/** Malformed id against a uuid column. */
export function isInvalidUuidInput(error: unknown): boolean {
  return (
    pgDriverMeta(error).code === PG_INVALID_TEXT &&
    errorChainMessages(error).some((m) => m.includes("type uuid"))
  );
}
