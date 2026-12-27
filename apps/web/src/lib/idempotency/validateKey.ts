/** Single validator contract for action and REST idempotency keys. */

const KEY_PATTERN = /^[a-zA-Z0-9_-]+$/;
const KEY_MAX_LENGTH = 256;

function isValidIdempotencyKey(key: unknown): key is string {
  return (
    typeof key === "string" &&
    key.length > 0 &&
    key.length <= KEY_MAX_LENGTH &&
    KEY_PATTERN.test(key)
  );
}

export function idempotencyKeyOrNull(key: unknown): string | null {
  return isValidIdempotencyKey(key) ? key : null;
}

/** Build a valid key from arbitrary components without unsafe separators. */
export function idempotencyKey(...parts: readonly (string | number)[]): string {
  return parts.join("-").replace(/[^a-zA-Z0-9_-]/g, "-");
}
