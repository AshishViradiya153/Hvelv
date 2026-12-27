/** Responses whose only top-level key is `data` are unwrapped to that value. */
export type UnwrapEnvelope<T> = T extends object
  ? keyof T extends "data"
    ? T extends { data: infer Data }
      ? Data
      : T
    : T
  : T;

export function unwrapEnvelope<T>(value: T): UnwrapEnvelope<T> {
  if (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    "data" in value
  ) {
    return (value as { data: unknown }).data as UnwrapEnvelope<T>;
  }
  return value as UnwrapEnvelope<T>;
}
